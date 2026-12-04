# Implementation Plan — V2.5 P2 Transformer Stations

**Status:** Approved for execution 2026-12-04 (decisions confirmed with the phase plan).

## What we are building
First-class transformer stations: a list, a profile, registration, inverter association and QR, built on the existing position model so maintenance, documents, history and QR keep working.

## Language
- **Station:** a `device` position whose equipment type is flagged `station` (the Transformer type, by default), with its installed unit. Permanent identity is the position id (QR token) plus the unit's asset ID.
- **Association:** an active AC connection from an inverter into the station. Derived lists come from connections; nothing is copied.
- **Protection / other equipment:** devices connected to the station either way; protection and distribution categories are listed as protection.

## Decisions
1. No new collection. Type flag `station: true` on the Transformer type (migration v18). Owners can flag other device types in a later phase.
2. Domain `js/domain/stations.js` (derived data) and actions `station.register` (position + unit + installation + optional location, all or nothing; Owner only) and `station.associate` (all-or-nothing AC links; ending a link uses the existing `connection.end`).
3. Pages: `#/stations` (filters, table, counts) and `#/stations/:id` with tabs Overview, Associated equipment, Maintenance, Documentation, History, QR. Position links to stations resolve to the station page, including the QR landing route; the old position page redirects.
4. Station QR reuses the V2.13 QR system (token = position id, never regenerated, PNG / PDF / print / bulk through the existing labels page).
5. Inspections may target `device` positions so stations take part in inspections; plans already allowed devices.
6. Out of scope here: station import kind and station PDF profile (P4), diagram hotspots (P3).

## Risks
- Existing links to `#/positions/:id` for transformers keep working through a redirect.
- One transformer per plant in the seed; multiple stations are covered by tests.

## Steps
1. Catalog flag and migration v18; domain; actions; inspection targets.
2. Views, routes, navigation, link resolution, i18n.
3. Unit tests (registration, association, derived lists, permissions, migration, scale); browser tests; completion report; commit.

## Success criteria
- Register a station, open it by QR, associate several inverters, open each inverter profile.
- Maintenance, documents, history and faults show on the station; relationships survive edits.
- A plant with about 11,000 panels loads the station overview quickly.
- `npm test` and `npm run test:e2e` pass.

## Completion report (2026-12-04)

**Implemented**
- **Station type:** the Transformer equipment type is flagged `station` (migration v18). A station is a device position of a station type with its installed unit; no new collection.
- **Domain `stations.js`:** station list, associated equipment (inverters from active AC links, protection and distribution devices, other connected devices), unlinked inverters of the plant, maintenance summary (open and completed work orders, faults, inspections, plans, next due; history of earlier units stays included), one summary row per station.
- **Actions:** `station.register` (Owner: position, unit with asset ID, installation on the given date, optional location, all or nothing; code `<plant>-TR<n>` assigned automatically) and `station.associate` (links several inverters in one batch; refuses cross-plant, already linked or duplicate selections). Ending a link uses the existing `connection.end`. Device positions can now be renamed and annotated; inspections may target devices.
- **Pages:** `#/stations` (filters by plant and status, table with inverters, open work orders, open faults, next maintenance) and `#/stations/:id` with Overview (identification, installed unit, connected load against rating, technical data), Associated equipment, Maintenance, Documentation, History and QR code tabs. A technician sees the page and can report faults; registering, replacing and editing stay with the Owner.
- **QR:** the existing QR system; the token is the permanent position id. Scanning (`#/q/<id>`) and the old `#/positions/<id>` link open the station page; the QR does not change when the station is edited or its unit replaced.
- **Fixes found on the way:** card headers wrap on narrow screens and history feed rows no longer widen the page.

**Tested**
- Unit tests: station detection, derived lists, registration (every refusal leaves the data unchanged), QR permanence after edit and replacement, association rules, maintenance history across a replacement, migration v18, integrity checks, and a plant with 11,400 panels (60 inverters × 190) whose station overview computes in well under 500 ms.
- Browser tests: list, filters, profile tabs, opening an associated inverter, QR landing, registration through the dialog, link and unlink, technician and viewer limits, Macedonian phone without overflow.

**Known limits**
- Seed data has one station per plant; multiple stations are covered by tests.
- Station import and the station PDF profile arrive in P4; diagram links to stations in P3.
- Association uses AC links from inverters. Other protection equipment appears when it is connected to the station in the topology builder.
