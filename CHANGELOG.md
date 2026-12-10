# Changelog

## V5.3 — 2026-12-10 (production, contacts, plant map, deadlines)
No new sidebar areas: each feature sits inside the existing six.
### Added
- Production (plant tab "Производство" and Reports → Производство): monthly kWh per plant against expected (kWp × the Owner's monthly yield × days), index, kWh/kWp, PR only when the month's irradiation is entered, revenue (cost viewers), lost-to-stops estimate; plants under 90 % flagged. Entry from a meter reading or import of the portal's monthly report (CSV/XLSX, header synonyms, plant by code or name, European numbers).
- Contacts (Локации → Контакти, also in the technicians' menu): distribution operator dispatch, emergency services, insurer, landowner, security, cleaning, equipment service… per plant or for all; emergency first; tap to call. Shown on the plant page and on its work orders.
- Plant map (Локации → Мапа на централи and a dashboard card): each plant at its coordinates coloured by state (producing / needs attention / out of service / not producing). Leaflet 1.9.4 (vendored) with OpenStreetMap; without a network the list below the map still works.
- Deadlines (Одржување → Рокови): recorded deadlines (insurance, grid contract, permits, licences, authority inspections, land lease) with Renew (history kept), plus documents with an expiry date, warranties (grouped per plant, model and date; ended over 30 days ago left out) and equipment checks falling due (meter calibration, transformer oil test). Dashboard: "Deadlines in the next 30 days (or overdue)".
- Demo data for all four (fictitious), added once to new, existing and reset demo stores.
- Plant map, improved: coloured pins with the plant code, "show all plants" and "my location" buttons, "Directions" from each plant (opens the phone's maps app).
- Set a plant's location (Owner): from the plant page or the map list. Search a street or place (OpenStreetMap Nominatim: only on pressing Search, at most one search per second), paste coordinates or a map link (decimal, degrees-minutes-seconds, Google Maps, OpenStreetMap, Apple Maps, geo:), or tap the map and drag the pin; warning for points outside North Macedonia; optionally saves the found address.
### Changed
- CSV separator detected over the first 10 lines (exports that start with a title line).
- Render-time mixed-file errors also trigger the one-time self-heal reload.
### Storage
IndexedDB version 28 (production, contacts, deadlines).

## V5.2 — 2026-12-06 (QR quick actions, layout gaps)
### Added
- QR menu in the page header of sites, blocks, inverters, stations and units: download PNG, SVG or print a label from any tab; "View QR code" opens the QR tab.
- Everyone can download QR codes (PNG, SVG). Each download is recorded (who, when, role, format) and listed under "Download history" on the QR tab for people who may read the audit log.
- Two new permissions in Roles and permissions and in per-person overrides: "Download QR codes" (all roles by default) and "Print QR labels" (Owner by default; before, label printing required "Edit records"). Label PDFs keep the print history and the reprint reason.
- Scan QR works on every phone: built-in QR reader (jsQR 1.4.0, Apache-2.0, loaded only when needed) where the browser has no native reader (iPhone/iPad Safari, Firefox); square aiming frame, torch button where the camera supports it, vibration on success.
- "Scan from a photo": take or choose a picture of a label when live camera access is not possible.
- Clear messages when camera permission is blocked (with where to allow it), when there is no camera, or when the address is not https.
- Lost production in kWh and денари (always marked "Проценка"): stopped kWp × expected yield for that month and time of day × stopped time. Stops come from downtime records and "Not working" status history; a unit with no recorded start is not given an invented past loss.
- Shown on faults, work orders (next to the existing priority estimate), incidents, a "Production loss" card on each plant (stopped now, this month, this year), a dashboard tile (Owner) and the reliability report (period figure follows the filters).
- Owner "Estimate settings": price per kWh and expected yield per month (defaults typical for North Macedonia). Money is shown only to people who may see costs.
- Alarms (Одржување → Аларми): import alarm/event exports from FusionSolar or SMA Sunny Portal (CSV or XLSX). Columns are found by name in English, Spanish, German or Macedonian, also under a title line; the person checks the mapping and a 3-row preview before importing. Times are read as local plant time (CET/CEST). The format is labelled unverified until a real export is tested.
- Devices matched by serial number (SN/ESN), then by position code or inverter name; unknown devices wait as "Непознат уред" and can be assigned.
- Critical and major alarms on known devices become faults at once (fault source "Аларм од инвертор", fault time = alarm time), or join the open fault for the same alarm; minor alarms and warnings wait under "За преглед" (create fault or dismiss with a reason). Re-imports skip alarms already imported; a cleared alarm is noted in its fault's history (the fault stays open for people to close).
- "Демо аларми" button; "Аларми за преглед" on the dashboard's needs-attention list.
- XLSX reader keeps the time of day when asked (used for alarm exports only).
- Owner alerts (Administration → Известувања за сопственикот): critical and major inverter alarms, an inverter stopped longer than X minutes (default 60), overdue work orders, low stock (off by default). Each occurrence alerts once; what is already true when alerts start is recorded, not sent.
- Channels: the bell and browser notifications on the Owner's devices (prototype: while the app is open or in a background tab; clicking opens the alert's page). Email (Resend) and Viber show the exact message production would send; nothing leaves the device in the prototype.
- Quiet hours (default 22:00–07:00, Skopje time; critical alerts still come through) and a daily summary (default 07:30: held alerts, kWp stopped now, open critical faults). Log of recent alerts with the result per channel and a test alert.
- Checked by the app's scheduler at start, after changes that can raise an alert, and every minute.
- Offline field mode: changes a person makes without a network go into an outbox on the device (kept across reloads); a status pill shows "N changes waiting to sync" with the list, and "N changes synced" when the connection returns. Work orders changed offline show "Чека синхронизација". In the prototype the data is already on the device, so syncing clears the outbox; in production each entry is sent to the server.
- Verified offline end to end: the app reopens without a network (service-worker cache), the person stays signed in, a fault can be reported, field screens open, and the change syncs when back online.
- Macedonian offline wording: "Нема мрежа" instead of "Офлајн".
- Fix (seen on iOS, Messenger's browser): after a deploy, sign-in could fail with "Настана грешка" until a manual refresh. Cause: on a weak connection the offline cache can serve an old copy of one file next to new ones. The app now detects this kind of mixed-version error, drops its cached files and reloads once by itself (at most once a minute, so a real bug cannot loop). An older open copy of the app also closes and reloads when a newer version upgrades the on-device database, instead of blocking it.
### Migrations
31 (stored roles get "Download QR codes" where they can view, and "Print QR labels" where they could edit records). IndexedDB version 26 (new alarms and ownerAlerts stores).
### Changed
- QR tab: save actions sit directly under the code (primary "Download image (PNG)"), details on the right.
- Header search takes a fixed share of the bar, so its hint is no longer cut off at 1440 px.
- Tables: codes never break mid-code; detail columns (priority 3) hide below 1600 px, so the inventory list fits a laptop without sideways scrolling.
- Phone: filters and table search use the full width.
- Macedonian demo data: "панел" instead of "модул" for PV panels, "фотоволтаична" instead of "фотонапонска" (new demo data only; use "Врати ги демо податоците" to see it).

## V5.1 — 2026-12-06 (landing, logo, Macedonian wording)
- Landing page and separate sign-in with three demo accounts (Owner, Technician, Viewer).
- New SolarOps logo and favicon.
- Macedonian terminology aligned with Macedonian solar literature: централа, инвертор, панел, стринг; "создава" instead of "креира".

## V5.0 — 2026-12-06 (UI/UX redesign)
Same product scope and data; reorganised so the right feature is easy to find. Details: `docs/v5/`.
### Changed
- Light theme by default; slate neutrals; light sidebar with six areas (Почетна, Локации, Опрема, Одржување, Залихи, Извештаи), accordion behaviour, collapsible icon rail on desktop.
- Administration (people, roles, approvals, import/export, backups, system) moved to the user menu → Administration hub; help, academy, news and support in the header help menu; reports collected in a Reports hub.
- Dashboard: summary figures, needs-attention list, overdue work orders, this week, approvals, low stock, portfolio last; first-time state.
- List template: whole row opens the record, column priorities (no sideways scrolling on laptops), wrapping headers; phone rows become cards.
- Detail template: up to three visible actions + "More actions"; up to six tabs + "More ▾"; tab and scroll position kept when switching tabs.
- Form template: sections, optional fields under "More options", errors under the field.
- Consistent Macedonian term "инвертор".
### Added
- Plant structure explorer (site → block → inverter → MPPT/string → panel) and a site Structure tab.
- Connected-equipment summary on profiles (location, feeds into / fed by, contains, installed unit).
- Site Diagrams tab; generated inverter layout drawing per site with a live-status marker per inverter (migration v30).
- Import several files at once: spreadsheets recognised (incl. FusionSolar device lists), DXF to the drawing import, PDF attached as reference (content not read).
- Export scope preview; QR identity note on import results.
### Migrations
30 (site layout drawings). Content version 5 (release note 5.0.0, navigation article). Back up before upgrading real data.

## V4.0 — 2026-12-05 (Operational readiness & business validation)
Browser-only. Anything that needs a server is shown BLOCKED / INTEGRATION REQUIRED on `#/readiness`, never as live.
### Added
- Multi-site overview, technician workload and schedule conflicts, approvals with rules/history/escalation.
- Incidents and downtime (hours, no invented money), warranty and lifecycle, condition indicators with manual and file-imported readings, reliability with source records.
- QR identification checks, offline app shell (installs from generated precache), parts compatibility, replenishment with purchase requests (approved → DRAFT order only), cost reporting extensions.
- Data-quality dashboard, integrations page (file import with column mapping and log), local monitoring, readiness registry.
- Docs: `docs/v4/` (audit, decisions, security review, backup/DR, API contract as FUTURE, final report).
### Changed
- IndexedDB version 24 (new collections), migrations up to 29; release note 4.0.0 (content version 2).
### Known limits
See `docs/v4/FINAL.md`. Macedonian text of V4 screens needs native review. Back up before upgrading real data.

## V3.0 — 2026-12-05
### Added
- Landing page in front of sign-in with real previews; role-based onboarding with saved progress and an Owner team view.
- Guided tours (6) with spotlight, keyboard control and saved completion; a top-bar Help menu.
- Help and manuals: 31 bilingual articles (employee, Viewer, Owner-only), local ranked search with highlighting, FAQ and troubleshooting accordions, article and whole-manual PDF.
- Contextual help on every screen, driven by data, with a coverage guard test.
- Documentation management (Owner): drafts, immutable published revisions, restore, images, tags, related articles, screen links, stale-feature flags, reader feedback.
- Training Academy: three learning paths, practical exercises in an isolated in-memory training sandbox, graded assessments, PDF certificates with revocation, assignments, learning dashboard with gated export.
- Support requests with a thread and notifications; release notes and announcements with unread counts; starter content refresh that never overwrites the Owner's edits.
- Capability `manageKnowledge` (Owner only, not delegable). Collections for onboarding, tours, documentation, learning, support and news (IndexedDB version 17).
### Changed
- Technician narrowed to maintenance work (no `editRecords`, `managePlans`, `uploadDocs`) — migration v22.
- Integrity checker covers documentation, learning and support references.
### Fixed
- Catalogue showed "NaN" for text specifications such as the meter accuracy class.
- Technician article omitted the mandatory permit to work before starting a job.
### Migrations
22 (technician), 23 (documentation categories, capability), 24 (starter manuals), 25–27 (academy, practice, assessments), 28 (release notes). Forward only: take a backup before upgrading real data.
### Known limits
No backend; browser-only enforcement; local search without stemming; exercise results are self-recorded; Macedonian text needs native review.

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
