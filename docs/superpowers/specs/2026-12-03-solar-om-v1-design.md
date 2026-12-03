# Solar O&M V1 Prototype — Design Spec

- **Date:** 2026-12-03
- **Status:** Approved
- **Source prompt:** `docs/PROMPT_V1_DEEP.md`

## 1. Goal and audience

This is an interactive prototype of a solar asset and maintenance management system. It is built first for one client company: a solar owner and their technicians in North Macedonia. The data model is ready for multiple companies so it can become SaaS later.

The core of the product is one loop:

**fault → work order → coded diagnosis → parts + labour → warranty → asset history + cost**

All other modules exist to feed that loop or to read from it.

**Non-goals for V1:**
- Live production monitoring: no MW, uptime, CO₂ or weather widgets.
- Real authentication, real email delivery, real backend.
- Multi-tenant administration screens. The data model supports tenants; there is no UI for managing them.

## 2. Decisions

| Decision | Choice | Reason |
|---|---|---|
| Seed data | Synthetic, from a deterministic generator (`tools/seed.js`, fixed PRNG seed). Labelled "Synthetic data" in the UI. | No real files yet. The same script will later ingest real exports. |
| Audience | Client first, multi-tenant-ready | Every record has `orgId`. |
| Fleet | 5 sites in North Macedonia, 0.5–5 MWp, string inverters | Matches the typical local operator. |
| Stack | Vanilla ES modules, no build step, IndexedDB, hash router | No dependencies. Domain logic is portable to production. |
| Icons | Lucide, as inline SVG strings | No CDN at runtime. Works offline. |
| Fonts | Fira Sans (UI), Fira Code (IDs and numbers, tabular figures). System fallback. | Readable on dense data screens and works offline. |

## 3. Domain model

### 3.1 Entities

All entities share these fields: `id` (ULID-style, immutable), `orgId`, `createdAt`, `createdBy`, `updatedAt`, `updatedBy`.

- **Org**: name, currency (`MKD`), secondary currency (`EUR`), FX rate, tariff (MKD/MWh), settings (see §7).
- **User**: name, role (`admin` | `employee`), email, phone, active flag, permission overrides, notification preferences.
- **Position** (functional location): `parentId`, `kind` (`site` | `block` | `inverter` | `mppt` | `string` | `module`), `code` (human-readable, e.g. `SK01-B-INV03`), `name`, kind-specific attributes:
  - site: address, city, lat/lng, `kWp` (derived), `layout` (SVG reference and marker coordinates).
  - block: `layoutX` and `layoutY` on the site layout.
  - inverter: `layoutX` and `layoutY`, rated kW.
  - string: module count.
  - Positions are never deleted. They can only be marked `decommissioned`.
- **EquipmentModel**: manufacturer, model, type (`inverter` | `module`), specifications (kW or Wp, MPPT count, warranty years), service intervals.
- **Equipment** (serialised unit): `modelId`, `serial`, `status` (configurable list; defaults: `operational`, `in_maintenance`, `not_working`, `out_of_service`), `lifecycle` (`in_stock` | `installed` | `removed` | `rma` | `scrapped` | `retired`), purchase date, purchase cost, warranty end, `replacedById`/`replacesId`.
- **Installation**: `equipmentId`, `positionId`, `from`, `to` (null while current). Invariant: one equipment unit has at most one open installation, and one position has at most one open installation.
- **WorkOrder**: `number` (`WO-000123`), `type` (`corrective` | `preventive` | `inspection_followup` | `warranty`), `positionId`, `equipmentId` (the unit installed when the WO was created), `siteId` (derived and cached for querying), `title`, `description`, `priority` (`low` | `medium` | `high` | `critical`), `suggestedPriority`, `priorityOverrideReason`, `status`, `assigneeId`, `reportedAt`, `reportedBy`, `startedAt`, `completedAt`, `problemCode`, `causeCode`, `remedyCode`, `findings`, `completionNote`, `permitChecklist` (items with done flag), `estLostKWh`, `estLostValue`, `pmOccurrenceId`, `inspectionId`, `comments[]`, `attachments[]`.
- **CostLine**: `workOrderId` | `purchaseOrderId` | `warrantyClaimId`, `kind` (`labour` | `part` | `external` | `purchase` | `replacement` | `warranty_credit`), quantity, unit cost, `amount` (credits are negative), `partId`, `userId` (labour), hours, date.
- **WarrantyClaim**: `equipmentId`, `workOrderId`, manufacturer, `rmaNumber`, `status` (`draft` | `submitted` | `approved` | `shipped` | `credited` | `rejected`), `creditedAmount`.
- **FailureCode**: `kind` (`problem` | `cause` | `remedy`), `code`, `label` (mk and en), `appliesTo` (equipment types).
- **ApprovalRequest**: `type` (`create_equipment` | `replace_equipment` | `transfer_equipment`), `payload`, `status` (`pending` | `approved` | `rejected`), `requestedBy`, `decidedBy`, `decisionNote`.
- **PmTemplate**: name, `appliesTo` (model IDs or equipment type), interval (`weekly` | `monthly` | `6m` | `annual` | days), task checklist, estimated hours.
- **PmSchedule**: `templateId`, `positionId`, `anchorDate`, `active`. It is attached to the inverter position, so the schedule survives a unit replacement.
- **PmOccurrence**: `scheduleId`, `dueDate`, `status` (`upcoming` | `due` | `overdue` | `wo_created` | `done` | `skipped`), `workOrderId`.
- **InspectionTemplate**: name, target kind, items (question, IEC 62446-2 reference, `failProblemCode`).
- **Inspection**: `templateId`, `positionId`, `assigneeId`, `status` (`assigned` | `in_progress` | `submitted` | `reviewed`), answers (`pass` | `fail` | `na` plus comment per item), `recurrence`.
- **Part**: part number, name, manufacturer, category, `minQty`, `criticality` (`A` | `B` | `C`), unit cost, `supplierId`, location, `leadTimeDays`. `qty` is derived from stock movements.
- **StockMovement**: `partId`, `kind` (`receive` | `issue` | `adjust`), `qty` (signed), unit cost, `workOrderId`, `purchaseOrderId`, reason.
- **Supplier**: name, contact person, email, phone, address, notes.
- **PurchaseOrder**: `number` (`PO-0042`), `supplierId`, `orderDate`, `expectedDate`, `lines[]` (`partId`, ordered qty, received qty, unit price), `status` (`draft` | `ordered` | `partially_received` | `received` | `cancelled`).
- **Document**: `ownerType` and `ownerId`, name, kind (`photo` | `datasheet` | `report` | `layout` | `other`), stored as a data URL or a seed placeholder.
- **AuditEntry** (append-only): `at`, `actorId`, `action`, `entityType`, `entityId`, `siteId`, `before`/`after` diff, summary.
- **Notification**: `userId`, `event`, `title`, `body`, `link`, `readAt`, `channel` (`inapp` | `email`), `emailState` (`queued` | `sent`, simulated).

### 3.2 Derived values (never stored)

- Counts per site, block and company.
- Status distribution: the current equipment at open installations, grouped by status.
- Part quantity: the sum of its stock movements.
- WO total cost: the sum of its cost lines.
- Asset lifetime cost: the sum of WO costs where `equipmentId` is that unit.
- Position cost: the sum of WO costs where `positionId` is within that subtree.
- KPIs: see §6.

### 3.3 Replacement and transfer

**Replace** (approved, or done directly if the setting allows):
1. Close the old unit's installation (`to = now`). Set the old unit's lifecycle to `removed`, `rma` or `scrapped` according to the chosen reason.
2. Create the new equipment record (new ID, new QR) and open an installation at the same position.
3. Link the two units: old `replacedById`, new `replacesId`.
4. Add a `replacement` cost line on the linked WO.
5. Write audit entries for every step.

**Transfer:** close the old installation and open a new one at the target position.

The history of both units stays intact. Nothing is merged or deleted.

### 3.4 State machines

Each state machine is a table in `js/domain/machines/*.js` with rows of the form: `from`, `to`, roles or permission required, guard function, effects.

**WorkOrder**
- `open → assigned`: needs an assignee. Admin or `canAssign`.
- `assigned → in_progress`: the permit checklist must be complete if `settings.requirePermit` is on and the WO is corrective.
- `in_progress ↔ on_hold`: a reason is required.
- `in_progress → completed`: guards are problem + cause + remedy codes, at least one labour line, a completion note of at least 40 characters, and findings.
- `open | assigned | in_progress | on_hold → cancelled`: admin only, reason required.
- Effects on completion: set `completedAt`. If the equipment status is `not_working`, propose setting it back to `operational` (the user confirms). If the equipment is under warranty and the remedy is `replace` or `rma`, propose a warranty claim. Mark any linked PM occurrence `done`. Notify.

**Equipment status change to `not_working`**, following `settings.faultRule`:
- `auto`: create a WO.
- `ask`: show a dialog offering to create one.
- `none`: only change the status.

**ApprovalRequest:** `pending → approved` (admin; applies the payload) or `pending → rejected` (admin; note required).

**PurchaseOrder:**
- `draft → ordered`
- `ordered → partially_received` or `received`, via the receive action, which creates stock movements.
- `draft | ordered → cancelled`

**Inspection:** `assigned → in_progress → submitted → reviewed`. On submit, failed items follow `settings.failedInspectionRule` (`auto_wo` | `propose_wo` | `none`). Each generated WO is prefilled with the item's `failProblemCode`.

**PmOccurrence:** a daily evaluator (run when the app loads, and from a "simulate date" control) moves occurrences `upcoming → due → overdue` by date. On `due` it applies `settings.pmRule` (`create_wo` | `remind` | `none`) with a configurable lead time in days.

### 3.5 Suggested priority

```
estLostKWh  = affectedKWp × specificYield(site, month) / daysInMonth × expectedDownDays
estLostValue = estLostKWh / 1000 × tariff
```

- `affectedKWp` comes from the position subtree.
- Priority bands come from `estLostValue` thresholds set in Settings.
- Users can override the suggested priority, but must give a reason.

### 3.6 Failure taxonomy (seed)

- **Problem codes:** P01 Inverter offline, P02 Inverter derating, P03 Isolation fault, P04 Overtemperature, P05 String low current, P06 String zero current, P07 Grid fault trip, P08 Communication loss, P09 Physical damage, P10 Hot spot / thermal anomaly, P11 Fan noise, P12 SPD indicator tripped.
- **Cause codes:** C01 Fan failure, C02 Clogged filter, C03 Connector burn (MC4), C04 Cable damage (rodent), C05 PID, C06 Soiling, C07 Shading / vegetation, C08 SPD end-of-life, C09 Fuse blown, C10 Firmware bug, C11 Grid disturbance, C12 IGBT / power stage failure, C13 Water ingress, C14 Unknown.
- **Remedy codes:** R01 Replace component, R02 Replace unit, R03 Repair, R04 Reset / restart, R05 Clean, R06 Retorque / reterminate, R07 Firmware update, R08 Warranty RMA, R09 Vegetation control, R10 No fault found.

Labels exist in both Macedonian and English.

## 4. Architecture

```
index.html
css/tokens.css  base.css  layout.css  components.css  views.css
js/main.js                     boot: open DB, seed if empty, start router
js/core/ulid.js  prng.js  dates.js  money.js  events.js (pub/sub)
js/store/db.js                 IndexedDB wrapper (open, tx, getAll, put, bulkPut, clear)
js/store/repo.js               in-memory cache + write-through; query helpers
js/domain/permissions.js       can(user, capability, settings)
js/domain/hierarchy.js         tree, subtree, counts, currentEquipment(position)
js/domain/machines/*.js        transition tables
js/domain/dispatch.js          dispatch(action, payload, actor) → validates, applies, audits, notifies
js/domain/costs.js  kpis.js  priority.js  pm.js  inventory.js  qr.js
js/i18n/index.js  mk.js  en.js
js/ui/h.js                     tiny hyperscript + escape + event delegation
js/ui/router.js                hash routes → view modules (#/wo/:id)
js/ui/shell.js                 sidebar, topbar, bottom nav, toasts, dialogs, drawer
js/ui/components/*.js          table (sort/filter/paginate), badge, card, form, tabs, chart (SVG), qr, timeline, empty
js/ui/views/*.js               one module per page
tools/seed.js                  deterministic generator → data/seed.json (also importable in browser)
tests/domain/*.test.js         node --test
tests/e2e/*.spec.js            Playwright
docs/domain-model.md  gaps.md  service-blueprint.md
```

**Rules:**
- `js/domain` must not touch the DOM or IndexedDB. It receives a repository interface.
- All state changes go through `dispatch`.
- Views re-render on `events.emit('change')`.

**Persistence:**
- IndexedDB `solar-om` holds one object store per entity, plus `meta` (seed version, simulated "today").
- "Reset demo data" in Settings clears the stores and re-seeds.

**Simulated time:** `today()` reads `meta.today`, defaulting to the real date. A Settings control can advance it, which demonstrates PM becoming due (scenario 9).

**Offline mode (simulated):**
- A toggle in the top bar sets an app-level `online = false` flag (independent of `navigator.onLine`).
- While offline, `dispatch` still writes locally and marks each change `pendingSync`. A sync badge shows the count.
- Going back online clears the flags. If a conflict was simulated, a WO status conflict appears in a review list.

**QR:**
- Payload: `${location.origin}${location.pathname}#/q/<id>`.
- `#/q/:id` resolves the ID to a position or equipment record and redirects to it.
- QR encoding uses a vendored, MIT-licensed QR generator (single file, `js/vendor/qrcode.js`) rendering to SVG. Byte mode, ECC level Q.
- PNG download goes through canvas.
- Label sheet: A4 grid, 3×8 labels, printed with `@media print`.

## 5. UI

### 5.1 Navigation (desktop ≥1024px: sidebar)

- **Overview:** Dashboard, Notifications
- **Assets:** Sites & Blocks, Equipment, Site Layouts, QR Manager
- **Maintenance:** Work Orders, Preventive Maintenance, Inspections, Approvals
- **Supply:** Inventory, Suppliers, Purchase Orders
- **Insights:** Reports, Costs, Activity Log
- **Admin:** Employees, Settings

On tablet (768–1023px) the sidebar is collapsible and shows icons only. On phone (<768px) the app uses a bottom nav with Home, My WOs, Scan, Report and More; More opens a drawer containing the full navigation.

### 5.2 Top bar

Global search (positions, equipment serial and code, WO number, part number), offline toggle with sync badge, notifications bell, language (MK/EN), theme (light/dark/sunlight), user switcher (demo: switch between admin and employees), and a "Synthetic data" chip.

### 5.3 Design tokens

Light theme:

| Token | Value |
|---|---|
| `--bg` | `#F8FAFC` |
| `--surface` | `#FFFFFF` |
| `--surface-2` | `#F1F5F9` |
| `--border` | `#E2E8F0` |
| `--text` | `#0F172A` |
| `--text-2` | `#475569` |
| `--primary` | `#0369A1` |
| `--primary-fg` | `#FFFFFF` |
| `--nav-bg` | `#0F172A` |
| `--brand` | `#F59E0B` (logo only) |
| `--ok` | `#15803D` |
| `--warn` | `#B45309` |
| `--danger` | `#B91C1C` |
| `--info` | `#1D4ED8` |
| `--neutral` | `#64748B` |

Dark theme:

| Token | Value |
|---|---|
| `--bg` | `#0B1120` |
| `--surface` | `#111827` |
| `--surface-2` | `#1F2937` |
| `--border` | `#334155` |
| `--text` | `#E2E8F0` |
| `--text-2` | `#94A3B8` |
| `--primary` | `#38BDF8` |
| `--primary-fg` | `#0B1120` |

Status colours are lightened in dark mode to keep 4.5:1 contrast.

**Sunlight theme:** a pure white background, `#000` text, heavier borders, larger base font (17px) and no greys below 7:1 contrast.

**Spacing:** 4px scale. Radius 6/10px. One elevation shadow plus a modal shadow. Motion 150–250ms, disabled when `prefers-reduced-motion` is set.

**Status badge:** icon, text and colour together, never colour alone.

### 5.4 Pages (each one is reachable and every control on it works)

- **Dashboard:**
  - Site filter.
  - KPI tiles: sites, blocks, inverters, modules, operational / in maintenance / not working, open WOs, overdue WOs, PM due and overdue, pending approvals, low-stock parts.
  - Charts: status donut, monthly cost bars (preventive vs corrective, 12 months), top 5 costly assets.
  - Recent activity and notifications.
- **Sites list and site detail.** Detail tabs: Overview (counts, status, kWp), Blocks, Equipment, Work Orders, Layout, Costs, Documents, History.
- **Block detail:** inverters, counts, maintenance history, QR (download PNG/SVG), notes, documents.
- **Equipment list:** filters for site, block, type, status, manufacturer, model and serial, with search.
- **Position or equipment profile.** Tabs: Overview (specifications, warranty, current unit), Work Orders, PM, Inspections, Lifecycle timeline, Costs (lifetime), Documents/Photos, QR, Comments.
- **Work Orders:**
  - List with saved filter chips: My open, Unassigned, Overdue, Critical.
  - Create (desktop) and Report (mobile, photo-first).
  - Detail: status stepper, actions by state, permit checklist, codes, parts issue (picker over inventory), labour, external costs, comments, attachments, completion report, warranty prompt.
- **Preventive Maintenance:** calendar list (upcoming, due, overdue), templates, bulk-apply a template to selected inverters, history.
- **Inspections:** templates editor, assigned list, fill-in form (pass/fail/N/A plus comment), review, reports.
- **Approvals:** pending, approved and rejected; detail with a diff of what will change.
- **Inventory:** parts list with low-stock flag, part detail with movement ledger, and receive/issue/adjust dialogs.
- **Suppliers:** list and detail with supplied parts and PO history.
- **Purchase Orders:** list, create/edit lines, order, receive dialog (per-line quantity).
- **Reports:** category picker, filters (date range, site, block, type, asset, employee, WO status, maintenance type), result table, CSV export, and "Excel/PDF (V2)" buttons shown disabled with a tooltip.
- **Costs:** breakdown by company, site, block, inverter, module or WO; monthly and yearly trend; preventive vs corrective; parts spend; warranty recovered.
- **QR Manager:** filter by kind, multi-select, download PNG/SVG, print label sheet, and a scan simulator (paste or select an ID → navigate).
- **Site Layouts:** an SVG layout per site (generated from block and inverter coordinates), status-coloured markers, wheel or pinch zoom, drag pan, a click opens a side panel with a link to the profile, and a reset-view button.
- **Activity Log:** filters for user, date, site, entity and action. Read-only.
- **Notifications:** inbox, mark read, email outbox (simulated), and preferences per event × channel.
- **Employees:** list, profile, role, active flag, permission overrides.
- **Settings:** company, language/theme defaults, permissions matrix, approval requirements, fault rule, failed inspection rule, PM rule plus lead days, permit requirement, priority thresholds, tariff, status list, notification rules (company-level allowed events), simulated date, reset demo data.

## 6. KPIs (in `js/domain/kpis.js`)

| KPI | Definition |
|---|---|
| MTTA | mean of (`assigned` timestamp − `reportedAt`) over corrective WOs in the period |
| MTTR | mean of (`completedAt` − `reportedAt`) over completed corrective WOs |
| MTBF per model | (total installed unit-days in period) / (count of corrective WOs on that model) |
| First-time-fix rate | completed corrective WOs with no corrective WO on the same position within 30 days / all completed corrective WOs |
| PM compliance | occurrences done by due date + grace days / occurrences due in period |
| Backlog | count and median age of open WOs |
| Corrective:preventive cost ratio | corrective cost / preventive cost |
| Cost per kWp per year | site cost / site kWp, annualised |
| Warranty recovery | credited / (credited + replacement part cost on warranty-eligible WOs) |

## 7. Settings and permissions

Default `settings` values:

| Setting | Default |
|---|---|
| `employeeDirectEquipment` | `false` |
| `faultRule` | `'ask'` |
| `failedInspectionRule` | `'propose_wo'` |
| `pmRule` | `'create_wo'` |
| `pmLeadDays` | `7` |
| `requirePermit` | `true` |
| `priorityThresholds` | `{medium: 2000, high: 10000, critical: 40000}` (MKD) |
| `tariff` | `5500` (MKD/MWh) |
| `fxEUR` | `61.5` |
| `notificationRules` | (company-level allowed events) |
| `statuses` | (equipment status list) |
| `employeePerms` | see below |

Default `employeePerms`:

| Permission | Default |
|---|---|
| `uploadPhotos` | `true` |
| `uploadDocs` | `false` |
| `uploadInspectionReports` | `true` |
| `replaceAttachments` | `false` |
| `woAttachments` | `true` |
| `manageInventory` | `false` |
| `managePOs` | `false` |
| `assignWO` | `false` |

`can(user, cap)` works as follows:
- Admins pass every check.
- Otherwise the user's override wins, then the org default.
- `delete`, `manageEmployees` and `configure` are admin-only and not configurable.

The UI hides controls the user lacks a permission for, but shows the explanation where a whole page is denied.

## 8. Seed data (deterministic)

**Sites:**

| Code | City | Size |
|---|---|---|
| SK01 | Skopje | 2.4 MWp |
| BT01 | Bitola | 4.8 MWp |
| ST01 | Štip | 1.2 MWp |
| KV01 | Kavadarci | 0.6 MWp |
| SR01 | Strumica | 3.0 MWp |

**Blocks and inverters:**
- 3–6 blocks per site.
- Inverter models: Huawei SUN2000-100KTL-M2 (100 kW, 10 MPPT), SMA Sunny Tripower CORE2 (110 kW, 12 MPPT), Sungrow SG110CX (110 kW, 9 MPPT).
- Inverter count = kWp / 1.2 / rated kW, rounded. This gives 94 inverters in total (SK01 20, BT01 36, ST01 10, KV01 5, SR01 23).

**Detail depth:**
- SK01 has the full hierarchy: MPPT → strings (strings per MPPT sized so DC kWp per inverter ≈ rated kW × 1.2, 20–24 modules per string) → module positions. Each module has a serial and a flash-test Pmax (Wp ±3W around 550). That is 4,400 modules (20 inverters × 10 strings × 22).
- Other sites stop at inverter level, which demonstrates the optional depth.

**Users:**
- 1 admin: Bojan Stojanovski.
- 4 employees with Macedonian names. One is inactive.

**History:** 18 months.
- Corrective WOs from per-model monthly failure probabilities, plus PM occurrences.
- About 250 WOs in total, about 85% completed, with codes, labour (1,200 MKD/h), parts and occasional external costs.
- 3 replacements, including one with an RMA credit.
- Open set: 4 open, 3 assigned, 3 in progress, 1 on hold.

**Supply:**
- 25 parts (fans, filters, SPDs, fuses, MC4 connectors, comms boards, a spare module, a spare inverter).
- Some below `minQty`.
- 4 suppliers.
- 8 POs across all statuses.

**Inspections:** 3 templates (inverter quarterly, site annual IEC 62446-2 visual, string check) and about 30 completed inspections, a few with failures.

**Other:**
- 2 pending approval requests: one replacement, one new equipment.
- Notifications and audit entries derived from the generated history.

## 9. Demonstration scenarios (also the e2e suite)

1. An employee reports a faulty inverter (via scan or the Report page). The fault rule runs and a WO is created.
2. The admin assigns the WO.
3. The employee completes the permit, records codes, parts, labour and the completion report, and the WO completes.
4. An employee requests a replacement inverter, which creates an approval request.
5. The admin approves. The installation swaps, both histories are intact, and the QR for the new unit is new.
6. An inspection fails. The failed-inspection rule runs and a WO is proposed or created.
7. A part is issued to a WO. The quantity decreases, a cost line appears, and the low-stock notification fires.
8. A PO is received. The quantity increases and the PO status updates.
9. Advancing the simulated date makes PM due. The PM rule runs and a WO or reminder is created.
10. The admin opens the Costs/Reports page for a site, filters, and exports CSV.
11. Offline: a WO is updated while offline, the pending badge shows, and going back online syncs it.

## 10. Testing and verification

- `node --test tests/domain`:
  - Invariants: referential integrity, at most one open installation per unit and per position, derived counts equal raw counts, completed WOs satisfy their guards.
  - Every state transition, allowed and denied.
  - Permissions.
  - Costs, KPIs and priority.
  - Inventory ledger.
  - Seed determinism (same seed, same hash).
- Playwright: scenarios 1–11, at 1440px and at a 390px phone width.
- An axe-core run on the main pages.
- `docs/verification-report.md` lists each check, its result and the evidence.

## 11. Milestones

| # | Scope | Exit criteria |
|---|---|---|
| M1 | Foundation: core utils, IndexedDB repo, seed generator, domain hierarchy, permissions, dispatch + audit, i18n, theme, app shell, router, components (table, badge, dialog, toast, tabs, charts), Dashboard, Sites/Blocks, Equipment list + profile (read) | Domain tests green. Shell navigable on desktop and phone. Dashboard counts derived. |
| M2 | Core loop: WO machine, create/report, detail, permit, codes, labour, parts issue, completion, fault rule, warranty claim, approvals, replace/transfer, lifecycle timeline, QR identity + `#/q/:id` | Scenarios 1–5 and 7 pass. |
| M3 | PM templates, schedules, evaluator, simulated date; inspections templates, fill, review, failed rule | Scenarios 6 and 9 pass. |
| M4 | Inventory screens, suppliers, POs + receiving | Scenario 8 passes. |
| M5 | Reports + CSV, Costs, QR Manager + label sheet, Site Layouts, Activity Log, Notifications + prefs + email outbox, Employees, Settings (all), offline sim | Scenarios 10 and 11 pass. axe clean. Verification report written. |

## 12. Risks

- **Scope.** Mitigation: milestones with exit gates. Modules 3–5 are kept thin but every flow in them is complete.
- **IndexedDB volume** (about 4,400 modules plus history). Mitigation: bulk insert inside one transaction, an in-memory cache, and tables that virtualise or paginate (50 rows per page).
- **Vanilla UI complexity.** Mitigation: one `h()` helper, delegated events, a full re-render of the view only on change. Views are kept small.
- **Synthetic data credibility.** Mitigation: realistic models and codes, MKD figures checked against local labour rates, and a visible "Synthetic" label. Real-data ingestion goes through `tools/seed.js` later. Gaps are listed in `docs/gaps.md`.
