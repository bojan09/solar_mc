# Solar Asset Management — Master Prompt V2.5 (condensed record)

Source: the user's V2.5 master prompt (sections 1–19). This file keeps every requirement, shortened. The original text was supplied in the session.

**Position:** Prototype V2 → V2.5 → V3 → V4 → Production V1. Additive phase. Maintenance platform, not engineering design or monitoring.

## Rules (§2)
Preserve V2 (no restart, no removal, no duplicate modules, no broken navigation). Everything must function (no decorative controls). Backward compatible: safe, non-destructive migrations, rollback considerations. Stay in V2.5 scope; prepare, do not build V3/V4.

## Foundation (§3, §4)
Existing modules stay. Hierarchy: Company → Sites → Blocks → Electrical equipment → Inverters → MPPTs → Strings → Panels; transformer stations and protection equipment supported. Every equipment record: ID, type, manufacturer, model, serial, install date, status, location, parent, associated equipment, specs, documents, maintenance / inspection / fault history, warranty; relationships stored as data. 150–200 panels per inverter, individually identified, usable with thousands of records (search, filter, pagination, grouping, expandable tree). Lifecycle: permanent identity; replacement / relocation / decommission preserve history and link old to new.

## Transformer stations (§5)
First-class entities: ID, name, QR, serial, manufacturer, model, specs, install date, site/block, location, status, maintenance, documents, inspections. Profile: overview (+QR), associated equipment (inverters, protection), maintenance (upcoming, completed, open WOs, inspections, faults), documentation (technical, diagrams, inspections, attachments), history (maintenance, replacements, status changes, incidents). QR is permanent, opens the profile, never regenerated on edits; PNG / PDF / print / bulk / permission-controlled; extend the existing V2 QR system.

## Electrical diagrams (§6)
Upload, view in-app with zoom and navigation, associate with sites / blocks / stations, versions, documents. Diagram elements may reference real equipment records (open profile) and show maintenance status, open WOs, faults, inspections. No CAD, no design tools, no calculations, no monitoring, no telemetry. Basic markers allowed.

## Import (§7)
.xlsx and .csv; workflow: type → upload → validate → map columns → preview → duplicates → missing/invalid → confirm → process → report. Kinds: equipment, bulk updates, stations, inverters, MPPT/strings, panels, technical updates, relationships. Validate duplicates, identifiers, required fields, types, parents, site/block refs, values, structure. Result counts (processed / created / updated / skipped / failed / warnings), error report download, no partial corruption.

## Export and backup (§8)
Dedicated "Data Export & Backup" section, owner-complete, employees none by default. Excel exports (equipment, sites, blocks, categories, stations, inverters, MPPTs, strings, panels, spare parts, inventory, maintenance, work orders, inspections) with filters (site, block, type, status, install date, maintenance date, combinations) and relationships. PDF reports (registers, profiles, maintenance, work orders, inspections, stations, inventory) with date, identifiers, company. Complete database backup (not an Excel export) covering company, sites, equipment, relationships, maintenance, WOs, inspections, inventory, suppliers, users and permissions, documents, audit, configuration; manual backups, history, timestamps, status, IDs, download, restore (owner only, stricter), integrity verification, retention. Never claim restorable unless verified. Backups protected.

## Audit (§9)
Every import / export / backup writes an entry: operation ID, type, user, role, time, original and generated file names, format, scope (sites, blocks, categories), counts (processed, created, updated, skipped, failed), status, errors. Detail view, file tracking (re-download if retained, say when gone), error reports, append-only, no edit or delete by anyone. Three distinct systems: Import & Export History, Application Audit Log, Database Backup History.

## Roles and permissions (§10) — as amended by the user
Exactly three roles: **Owner** (everything), **Technician** (maintenance work), **Viewer** (read-only). Configurable permissions checked in the UI and at the data-operation level; owner controls import, export, backup, audit, equipment, maintenance, inventory. Least-privilege defaults.

## Field (§11)
Desktop, tablet, phone. QR scan, profiles, inspections, faults, photos, work order updates. Offline: preserve if present (none exists); no silent overwrites.

## Maintenance integration (§12)
Stations, inverters, panels all take part in scheduling, PM, CM, inspections, faults, work orders, assignments, documentation, repair history, downtime, replacement; history follows the asset.

## UI (§13, §14)
Premium enterprise design, consistent, compact, accessible. Macedonian primary, English secondary, no hard-coded text. Integrity, performance at scale, file management, security.

## Unresolved (§15)
"Mass" and "Static": meaning not established. Do not build or assume.

## Phases (§16) and acceptance (§17)
1 Audit; 2 Equipment architecture; 3 Diagrams; 4 Import / export; 5 Backup and audit; 6 Permissions and field; 7 Integration and regression. Acceptance tests cover stations and QR, diagrams, import / export accuracy, audit entries, backup and restore, permissions, and full regression.

## Deliverables (§18) and principle (§19)
Source, migrations, stations, station QR, diagram references, import, Export & Backup, history, permissions, localization, responsive UI, test results, known limits, technical docs, CHANGELOG, version V2.5, and an honest summary (implemented / improved / preserved / incomplete / V3). Priorities: integrity, relationships, maintenance usability, reliable import / export, secure backups, traceability, efficiency, scalability, maintainability.

## Decisions confirmed in session (2026-12-04)
- Phases are named P1–P7 under `docs/v25/` (V2.5 phase names already used in `docs/v2/`).
- Roles reduced to Owner (`admin`), Technician, Viewer. Technician: execute, inspect, report faults, record parts, upload documents, manage maintenance plans. Owner only: assign / cancel / verify work orders, approvals, purchasing, catalogue, import / export, costs, audit, employees, backups.
- Station = flagged transformer device position, not a new collection.
- PDF: own minimal text-PDF writer with embedded open-licence font (fallback: image pages).
- Backup: single zip with manifest and hashes, optional AES-GCM passphrase, dry-run restore plus pre-restore backup, retention, restore Owner-only. Browser-only limits stated honestly.
- Operations log and backup history append-only and hash-chained.
- All file exports gated by capability and logged.
- Diagrams: document type diagram plus hotspots; no editor.
