# V2 — V1 Audit and Implementation Assessment

- **Date:** 2026-12-03
- **Input:** `docs/v2/PROMPT_V2.md`
- **Codebase audited:** `main` @ d1ec139

**Tags used throughout:**
- [Certain] = verified in code or tests
- [Likely] = strong inference
- [Guessing] = estimate

## 0. Headline

V1 has a sound **domain core** but **no backend**.

- **What blocks V2:** Every user has a private copy of the data in their own browser (IndexedDB). There is no login, and every permission check happens in the browser. V2 §8 forbids exactly that: "never gain access … by manipulating frontend routes or requests". [Certain]
- **What this changes:** V2.1 must add a real server-side store with authentication and server-side enforcement. That is the "compelling technical reason" V2 §2 asks for before changing the stack.
- **What still works:** the existing domain logic, UI, i18n and tests carry over. [Likely]

## 1. V1 architecture

**Frontend**
- Vanilla ES modules, no build step, hash router. About 8,000 lines of JS/CSS.
- 26 views, component helpers, and a Lucide icon subset.
- No runtime dependencies except vendored `qrcode-generator`. [Certain]

**Domain**
- Pure modules in `js/domain` with no DOM access.
- Every write goes through `dispatch(action)`, which runs: validate → apply → audit entry → notifications → change event. [Certain]

**Data model** [Certain]
- **Functional locations** (`positions` tree: site → block → inverter → MPPT → string → module).
- **Serialised units** (`equipment`).
- **Dated `installations`** linking units to positions. Replacement and transfer already keep the full history.

**Storage**
- An in-memory repository with write-through to IndexedDB.
- **This is the single point that must change.** The repository interface (`get/all/where/put/remove`) was designed to be swapped. [Certain]

**Tests**
- 93 unit tests (domain, seed invariants, i18n parity).
- 20 Playwright end-to-end tests (desktop and 390 px mobile). [Certain]

**Deploy**
- Netlify static site with CSP, `nosniff` and `noindex` headers. [Certain]

## 2. What is preserved (extend, don't rebuild)

| V1 asset | Kept as | V2 phase |
|---|---|---|
| Position tree + equipment + dated installations | The **asset structure** relationship and the core of lifecycle history | 2.4, 2.7 |
| WO state machine, permit, failure codes (ISO 14224 style), completion guards, lost-energy priority | Base of the WO module (states extended) | 2.9 |
| Approvals (replace/create/transfer) | Kept; becomes the "Waiting for approval" path | 2.7, 2.9 |
| Warranty claims + RMA flow + credits | Kept | 2.7, 2.16 |
| Inventory ledger (movements), suppliers, POs, receiving, low-stock reorder | Kept; reservations and compatible models added | 2.12 |
| QR identity (immutable ID, position QR vs unit QR, scan page) | Kept; bulk, PDF labels and history added | 2.13 |
| Documents (as of today: assets, PDF/images, permission per kind) | Kept; storage moves to the server, versions and multi-links added | 2.14 |
| Audit log (append-only), notifications | Kept; moved server-side | 2.2, 2.15 |
| i18n (en/mk, central dictionaries, parity test, mk formats) | Kept; **default language switches to Macedonian** | 2.1 |
| Design tokens, light/dark/sunlight themes, shell, tables, dialogs | Kept; density pass | 2.1 |
| M3 plan drafts (PM evaluator, inspections) | Reused inside 2.8 / 2.10 | 2.8, 2.10 |

## 3. What is missing, by phase

| Phase | V1 status | Main gaps |
|---|---|---|
| 2.1 Foundation | Partial | Server data store, **authentication and sessions**, server-side authorization, schema migrations, server-side validation, search on the server, mk as default |
| 2.2 Employees & permissions | Missing | 7 roles (V1 has admin/employee), module × action matrix, departments, employee profiles and activity, assignments |
| 2.3 Plants | Partial | AC/DC capacity fields, operational status, plant photos, assigned personnel, create-plant form |
| 2.4 Topology | Partial | **Physical-location model**, **electrical connectivity graph** (with history), extra equipment types (transformer, combiner, meter, weather station, …), hierarchy/physical/electrical views |
| 2.5 Equipment register | Partial | Configurable equipment categories/types, **technical profile schemas per type**, commissioning date |
| 2.6 Bulk import | Missing | CSV/Excel import, column mapping, preview, validation report, duplicate detection, import history |
| 2.7 Lifecycle | Partial | Status set (registered … retired, see §4 note), commissioning, retirement, relocation as a first-class event |
| 2.8 Maintenance plans | Missing (plan written) | Plans for plant/block/asset/**category**, calendar, assigned personnel, checklists by type |
| 2.9 Work orders | Partial | States accepted / waiting for parts / waiting for approval / closed, verification step, planned start, required parts (→ reservations) |
| 2.10 Inspections & faults | Missing (plan written) | **Fault report as its own record** (fault → WO), severity, condition reports, inspections |
| 2.11 Technician workbench | Partial | "My work" exists; a dedicated mobile workbench (today, upcoming, overdue, scan, checklist, parts, hours, submit) is missing |
| 2.12 Warehouse | Mostly done | Reservations, compatible models, multiple warehouse locations as records |
| 2.13 QR | Partial | Bulk generation, PDF label sheets, generation/reprint history |
| 2.14 Documents | Partial | Categories, search, **version history**, links to connections/plans/inspections, per-document access, server file storage |
| 2.15 Notifications | Partial | Preferences, role-based delivery, deduplication, warranty-expiry and overdue alerts |
| 2.16 Costs & reports | Missing | Cost breakdowns, filters, export |
| 2.17 Dashboards & reliability | Partial | Plant dashboard, MTBF/MTTR/failure frequency/downtime, measured vs entered vs calculated labelling |
| 2.18 Integration | — | 7 end-to-end workflows |

## 4. Required data changes

The target is Postgres. Every table has `org_id`, ULID-style `id`, `created_at/by`, `updated_at/by`.

**Identity and access**
- `users` (linked to auth)
- `departments`
- `roles`
- `role_permissions` (module, action)
- `user_roles`
- `user_assignments` (user ↔ plant/block, responsibility)

**Asset model (three independent relationships, V2.4C)**
- `equipment_categories`, `equipment_types` (with a JSON schema for technical fields).
- `models` (type, manufacturer, specs JSON).
- **Asset structure:**
  - `positions`: the existing functional-location tree.
  - `kind` is generalised to any equipment type.
  - Plants are positions of kind `plant`.
- `assets`: the existing `equipment`.
  - New fields: `asset_code` (permanent, human-readable), `type_id`, `specs` JSON, `commissioned_at`.
  - Two separate fields:
    - `lifecycle` = registered/installed/replaced/relocated/retired
    - `condition` = operational/warning/faulty/under maintenance/out of service
  - The V2 list mixes both on purpose for display; storing them separately keeps "a retired unit that was faulty" representable. [Likely]
- `installations`: unchanged (dated asset ↔ position).
- **Physical structure:**
  - `locations`: tree of zone/row/table/slot with optional coordinates.
  - `position_locations`: dated link from a position to a location, so moves keep their history.
- **Electrical connectivity:**
  - `ports` (optional, per asset type: MPPT inputs, string terminals, transformer LV/HV).
  - `connections`: from position/port → to position/port, `valid_from`, `valid_to`, `changed_by`, `reason`.
  - Connections attach to **positions** (the slot), so replacing a unit does not break wiring history.
- `visuals` / `documents` + `document_versions` + `document_links`:
  - One document can be linked to many targets: plant, block, asset, position, connection, location, plan, WO, inspection.
  - Each visual can store anchor coordinates to positions for future overlays.

**Maintenance**
- `pm_plans` (target: plant | block | position | category), `pm_schedules`, `pm_occurrences`, `checklists`, `checklist_items`.
- `fault_reports` (severity, category, target, photos).
- `work_orders` gets new states and fields `planned_start`, `verified_by/at`, `closed_by/at`.
- `wo_parts` (required → reserved → consumed).
- `inspections`, `inspection_answers`.

**Supply**
- Existing `parts`, `stock_movements`, `suppliers`, `purchase_orders`.
- New: `warehouses`, `bin_locations`, `part_models` (compatibility), `reservations`.

**QR / import / audit**
- `qr_labels` (generation and reprint history).
- `import_jobs` + `import_rows` (preview, errors, result).
- `audit_log` (append-only by trigger).
- `notifications`, `notification_prefs`.

**Constraints (examples)**
- Partial unique index: one open installation per position and per asset.
- Unique `(org_id, serial)` per model and unique `asset_code`.
- A check that no connection forms a cycle in DC strings.
- A trigger that blocks UPDATE/DELETE on `audit_log`.
- A trigger rejecting stock below zero.
- WO transitions validated by a table of allowed moves in a `SECURITY DEFINER` function.

## 5. Phase dependencies

```
2.1 Foundation ─┬─ 2.2 Employees/permissions ─┬─ (every module checks permissions)
                └─ 2.3 Plants ── 2.5 Register/types ── 2.4 Topology ─┬─ 2.6 Import (needs types + topology)
                                                                     ├─ 2.7 Lifecycle
                                                                     └─ 2.13 QR (identity on assets/positions)
2.7 ── 2.9 Work orders ─┬─ 2.10 Faults/inspections ── 2.8 Plans (creates WOs/inspections)
                        ├─ 2.12 Warehouse (reservations on WOs)
                        └─ 2.11 Technician workbench (needs 2.8–2.12)
2.14 Documents: storage in 2.1, links grow with each module
2.15 Notifications: events from 2.8–2.12 ── 2.16 Costs ── 2.17 Dashboards ── 2.18 Integration
```

## 6. Technical risks

1. **Backend choice and cost.** *(Resolved in §8: no backend during the prototype.)* V2 needs authentication, server-side enforcement, secure files, constraints and transactions. That cannot be done on Netlify static hosting alone.
   - **Recommended:** Supabase (Postgres + Auth + Storage + Row Level Security). The frontend stays vanilla JS plus one vendored client library.
   - **Free tier issues:** it pauses after 7 days without activity and has no point-in-time backups. Production needs Pro (about $25/month). [Likely]
   - **Conflict:** this collides with "no paid infrastructure". The zero-licence alternative is self-hosting Postgres + PostgREST + GoTrue on a company server, which brings operations work.
   - **Account limit:** your current Supabase account is on the Free plan with **2 active projects already** (MC Academy, Alphasignal). Free accounts allow 2 active projects, so a third needs a new organisation/account owned by the solar company, or an upgrade. [Likely]
   - The client's data should live in the client's own account anyway.
2. **Where business rules are enforced.**
   - V1 rules run in the browser. In V2 every write must be re-checked on the server:
     - permissions → Row Level Security;
     - invariants → constraints and triggers;
     - multi-step actions (complete a WO, replace a unit, receive a PO) → Postgres functions in one transaction.
   - This roughly doubles the work per action. Mitigation: the browser keeps the pure domain modules for instant feedback, and the server holds the authoritative checks. Shared test fixtures check that both agree. [Likely]
3. **Topology scale.**
   - Panel-level mapping means about 4,400 rows for a 2.4 MWp plant and about 8,700 for 4.8 MWp.
   - The electrical diagram must aggregate (inverter → MPPT → string counts) and expand on demand, or it becomes unreadable and slow. [Certain]
4. **Data reality.**
   - Panel-to-string mapping needs flash-test lists and string plans from the installer (`docs/gaps.md` #1–2). Without them panels can be registered per string as counts, with serials added later.
   - Import must allow partial depth per plant, as V1's seed already does. [Likely]
5. **"No mock functionality" vs demo data.**
   - Production starts empty and is filled by import.
   - The synthetic generator stays only for a separate demo/staging project and for automated tests.
   - Invented layouts (V1 computes block grid coordinates) are removed from production. The physical view shows neutral placeholders until real coordinates or drawings exist (V2 §3). [Certain]
6. **Excel import needs a parser.**
   - Recommend vendoring SheetJS Community Edition 0.20.x from its official CDN (Apache-2.0), loaded only on the import page.
   - The npm `xlsx@0.18.5` package is outdated and has known advisories. [Likely]
7. **Offline field use.**
   - V1 is offline by accident (everything is local). V2 with a server loses that. V2 does not require offline, but rural plants may have weak signal.
   - Plan: online-first with a read cache; offline write queue in a later version. [Guessing on how much the client needs offline]
8. **Scope.** 18 phases. Estimate: 20–30 working sessions. [Guessing]

## 7. Recommended order

| Step | Phase | Why here |
|---|---|---|
| 1 | **2.1** Foundation: Supabase project, schema v1 + migrations, auth (email + password), RLS baseline, repository adapter over the API, mk default, error/validation layer, migration of V1 data shape | Everything depends on it |
| 2 | **2.2** Roles, permission matrix, employees, departments | Every later module enforces it |
| 3 | **2.3 + 2.5** Plants and equipment register with types and technical profiles | Asset identity first |
| 4 | **2.4** Topology: structure (existing), physical locations, electrical connections, three views | Core of V2 |
| 5 | **2.7** Lifecycle on the new model (installation, commissioning, replace, relocate, retire) | Before import, so imported records go through the same events |
| 6 | **2.6** Bulk import | Real plants can be loaded from here on |
| 7 | **2.13** QR (bulk, PDF labels, history) | Cheap once identity is stable; needed for field work |
| 8 | **2.9** Work orders (new states, verification, closure) | Uses lifecycle and topology |
| 9 | **2.12** Warehouse (reservations, compatibility) | Needed by WOs |
| 10 | **2.10** Faults and inspections | Creates WOs |
| 11 | **2.8** Maintenance plans and calendar (reuses the M3 evaluator) | Creates WOs and inspections |
| 12 | **2.11** Technician workbench | Composes 2.8–2.13 |
| 13 | **2.14** Documents (versions, multi-links, categories) | Storage exists from 2.1; adds the library |
| 14 | **2.15** Notifications | Events exist by now |
| 15 | **2.16 → 2.17** Costs, reports, dashboards, reliability | Need history |
| 16 | **2.18** Workflow validation | Final |

The prompt lists 2.8 before 2.9. I invert them because a plan's output *is* a work order or inspection; building plans first would mean building against a WO model that is about to change.

## 8. Decision (2026-12-03): no backend during the prototype

The client decided that V2 stays a browser-only prototype. Supabase or another backend comes with production.

What this means for V2:
- Data stays in IndexedDB behind the existing repository interface (`get/all/where/put/remove`). Production swaps the adapter for the server API.
- **Authentication:** a local sign-in screen (choose an employee, PIN for the demo) replaces the user switcher. It is labelled as prototype sign-in.
- **Permissions:** enforced in the single write path (`dispatch` → `can()`) and in route guards. This is the code that moves to the server in production.
- **§8 limit:** without a server, someone with browser dev tools can bypass any check, so V2 cannot meet §8 ("never gain access … by manipulating requests"). This is accepted for the prototype and closed in production.
- **Schema:** designed as in §4 (Postgres-shaped records, IDs, constraints written as domain invariants plus tests), so the production migration is a translation, not a redesign.
- **Files:** stay as data URLs in IndexedDB (5 MB per file); production moves them to object storage.
- The recommended order in §7 is unchanged. In 2.1, replace "Supabase project, auth, RLS" with "schema versioning + migrations of the local store, prototype sign-in, route guards".

## 9. UI direction (client feedback, 2026-12-03)

The client wants denser, Fleetio-like screens.
- **Fixed now:** consistent vertical gaps between stand-alone cards, and a real empty state for the photos card.
- **V2.1 (design pass, all screens):**
  - Compact density (smaller card padding, 13–14 px tables).
  - Fewer full-width cards.
  - Section headers instead of boxed cards for secondary content.
  - Less navy, per V2 §6.
- **V2.9 (work-order page redesign, Fleetio pattern):**
  - Header strip: number, title, status, priority, asset, due date, plus primary actions.
  - Two columns:
    - Main: description, checklist/permit, diagnosis, line items (labour, parts, external) with a running total, completion report.
    - Right sidebar: assignment, dates, asset card, warranty, attachments.
  - Comments and history merged into one activity feed at the bottom.
