# Solar O&M Asset & Maintenance System — Prototype V1 (Deep Version)

## 0. Your role and the goal

Act as a solar O&M (operations & maintenance) systems engineer and a product engineer. Your job is not to build every screen; it is to build the **one operational loop this company runs every week** so faithfully that its owner and technicians recognise their own work in it, and so precisely that its numbers reconcile with their own records.

The core loop:

> **Fault found → work order → diagnosis (problem / cause / remedy) → parts & labour → close-out → asset history + cost + warranty claim**

Everything else (preventive maintenance, inspections, inventory, purchasing, QR, layouts, reports) exists only to the depth needed to feed or read from that loop. Breadth that is not wired to the loop is out of scope for V1.

Do not start coding until Phases 1 and 2 below are complete and approved.

---

## 1. Inputs: start from raw material, not from assumptions

Before designing anything, request and work from the company's real artefacts. Where an artefact is missing, record the gap explicitly. Do not invent a substitute and present it as real.

**Ask the owner for (minimum: one real site, end to end):**

1. **As-built documentation** for at least one site: single-line diagram (SLD), string plan / array layout drawing, inverter and module datasheets, and the PVsyst or design report.
2. **Commissioning records** (IEC 62446-1 style): string Voc/Isc, insulation resistance, I-V curves if available, and the module **flash-test list** (serial number + measured Pmax).
3. **Inverter alarm/fault history** exported from the manufacturer portal (e.g. Huawei FusionSolar, SMA Sunny Portal, Fronius Solar.web, Sungrow iSolarCloud), covering at least 12 months.
4. **How faults are reported today**: Viber/WhatsApp threads, Excel logs, paper checklists, phone notes. Get them raw, including messy and duplicate entries.
5. **Money**: 12–24 months of invoices for parts, external services and labour, plus any supplier price lists.
6. **Contracts**: O&M contract (response/resolution times, availability guarantees, if any), inverter and module warranty certificates, and any past RMA/warranty claims with manufacturers.
7. **Manufacturer service manuals**: the vendor-specified maintenance intervals (fan, filter, torque checks, firmware, SPD/fuse checks).
8. **Field observation**: 1 day shadowing a technician on a real site visit. Note what they carry, where signal drops, what they write down, what they forget, and what slows them down.

Seed data for the prototype must be **derived from these artefacts by a script** (anonymised where needed), not hand-typed. Where artefacts are unavailable, generate synthetic data with a documented generator whose parameters (fleet size, failure rates per component, cost ranges) come from the artefacts you did get or from cited industry sources, and label it synthetic in the UI.

---

## 2. Phase 1: Domain model (deliverable: written spec, no UI)

### 2.1 Functional location vs. equipment (the central modelling decision)

Model two distinct concepts, as in SAP PM / ISO 14224:

- **Functional location (position):** a permanent slot in the plant hierarchy, e.g. `SITE-SK01 / BLK-B / INV-POS-03 / MPPT-2 / STR-07 / MOD-POS-14`. It never moves or dies.
- **Equipment (serialised unit):** a physical device with manufacturer, model and serial number, **installed at** a position for a date range.

Consequences you must implement:
- Replacement = uninstall unit A from position P (A gets status Removed / Under RMA / Scrapped) + install unit B at P. Both histories stay intact and queryable. The position's history shows A then B.
- Transfer = uninstall from P1, install at P2.
- Costs attach to **work orders**, which reference **both** the position and the equipment unit at the time of work. Reports can therefore answer both "what has slot INV-POS-03 cost us" and "what has serial X cost us across its life".
- MPPT/string/module levels are optional per inverter. An inverter position may have no children.
- All counts are derived queries, never stored totals.

### 2.2 QR identity: decide what the sticker identifies
- **Block / position labels** encode the functional location ID (survives replacement).
- **Inverter equipment labels** encode the equipment ID (goes with the unit to RMA).
- **Modules:** do not default to individual QR stickers on thousands of modules. Identify modules by position + serial from the flash list. Support individual module QR only as an optional mode and justify it in the spec.
- Encoding: `https://<host>/q/<opaque-immutable-id>` (ULID or similar; never a name or serial). The scan resolves after authentication. Specify error-correction level and minimum printed size for the intended scan distance, plus the label material (UV/weather-resistant).

### 2.3 Failure taxonomy
Define coded lists (ISO 14224 / EN 13306 vocabulary), seeded from the real alarm history and fault reports:
- **Problem codes** (symptom: e.g. inverter offline, string low current, isolation fault, overtemperature)
- **Cause codes** (e.g. fan failure, PID, connector burn, SPD tripped, soiling, vegetation, animal damage, grid event)
- **Remedy codes** (replace, repair, reset, clean, retorque, firmware, warranty RMA)
- **Maintenance type**: preventive / corrective / predictive / warranty

Every completed work order requires problem + cause + remedy. Without them, "which model fails most and why" is unanswerable. That question is the main thing the owner is paying for.

### 2.4 State machines (explicit transition tables)
For **Work Order, Equipment status, Approval request, Purchase Order, Inspection, PM occurrence**, specify:
`from state → to state | who may trigger (role + permission) | guards | side effects (records created, notifications, activity log entries)`.

Required rules include:
- Equipment status and WO status are independent. Rules link them (e.g. a Not Working status raises a WO according to the admin setting: auto / ask / none).
- A WO cannot move to Completed without problem/cause/remedy, labour entry, and a completion note above a minimum length. Parts issue must happen through inventory, not free text.
- Safety: a corrective WO on DC/AC equipment requires a **permit-to-work / LOTO checklist** step before In Progress (configurable).
- A WO touching equipment still under warranty prompts a **warranty claim / RMA** record (manufacturer, RMA number, shipped date, returned/credited value). Credited value reduces net cost in reports.

### 2.5 Priority from consequence, not gut feel
Compute a suggested priority from **estimated lost energy value**: affected capacity (kWp derived from the hierarchy) × expected hours down × site-specific yield factor × tariff (€/MWh or MKD/MWh, admin-set). Technicians may override it, with a reason. This stays within scope (no live monitoring) and makes prioritisation defensible.

### 2.6 KPIs (defined formulas, not decoration)
Define each formula precisely: MTTA, MTTR, MTBF per model, first-time-fix rate, PM compliance %, backlog (count and age), corrective:preventive cost ratio, maintenance cost per kWp per year, warranty recovery %. Use EN 15341 and SolarPower Europe O&M Best Practice Guidelines definitions where they exist.

**Do not display** output MW, uptime %, CO₂ avoided, weather, or "all systems operating normally" unless they come from real data. V1 has no production data, so these must not appear. A fabricated uptime figure in front of the owner destroys credibility.

**Phase 1 deliverable:** `docs/domain-model.md` (ERD, state tables, taxonomy, KPI formulas, QR spec) plus `docs/gaps.md` (missing artefacts and the assumptions made in their place). **Stop for approval.**

---

## 3. Phase 2: Workflow and field reality (deliverable: service blueprint)

- Write a **service blueprint** of the fault-to-fix loop: actor, device (phone in the field / desktop in the office), connectivity, data captured, time taken. Base it on the shadowing day and the raw fault messages.
- Design the **technician flow mobile-first**: one-handed use, glove-friendly targets (≥48px), high contrast for direct sunlight, camera-first photo capture, scan QR → open record in ≤2 taps.
- **Offline**: the field flow must work with no signal (queue changes locally, sync later, show sync state clearly). In the prototype, simulate this with a connectivity toggle. The model must handle conflicts (last-writer-wins only where safe; flag WO status conflicts for review).
- **Desktop admin flow**: triage queue, assignment, approvals, cost review.

**Phase 2 deliverable:** `docs/service-blueprint.md` plus low-fidelity wireframes of the 6–8 core screens. **Stop for approval.**

---

## 4. Phase 3: Build the prototype

**Technology:** HTML, CSS, vanilla JS (ES modules), no build step, no runtime dependencies except a vetted QR library. Persistence: IndexedDB (localStorage is too small and synchronous for realistic data). Include a one-click "reset to seed data" action.

**Architecture** (so it ports to production):
- `data/` – JSON Schema for every entity; seed generated by `tools/seed.js` from the artefacts.
- `domain/` – pure functions: state machines, derived counts, KPI calculations, cost roll-ups, permission checks. **No DOM access here.** This is the layer that gets tested.
- `store/` – repository interface over IndexedDB (swappable for an API later), append-only activity log.
- `ui/` – views and components.
- `i18n/` – `mk` and `en` catalogues. Use `Intl.PluralRules('mk')`, `Intl.NumberFormat` and `Intl.DateTimeFormat` with `mk-MK`. Currency is configurable (MKD default, EUR secondary) and always labelled. Technical vocabulary must be reviewed by a native Macedonian speaker who works in electrical trades.

**Depth requirements, in priority order:**

1. **Core loop, complete:** report fault (mobile, photo, QR scan) → triage → assign → permit/LOTO → diagnose with codes → issue parts from inventory → log labour → completion report → warranty claim if applicable → history on position and equipment → cost roll-up.
2. **Replacement & transfer** via the functional location model, including employee request → admin approval (configurable).
3. **Preventive maintenance** generated from manufacturer intervals per inverter model. Due/overdue occurrences create WOs or reminders per admin setting, and PM compliance is computed.
4. **Inspections**: templates mapped to IEC 62446-2 activities. A failed item proposes or creates a WO pre-filled with the problem code.
5. **Inventory & POs**: only movements that the loop needs (issue to WO, receive against PO, adjust with reason). Low-stock threshold based on criticality and supplier lead time.
6. **Reports** that answer the owner's actual questions (collect these in Phase 1, e.g. "Which inverter model fails most, and why?", "What does each site cost per kWp per year?", "How much have we recovered through warranty?", "Which PMs are overdue and what is at risk?"). CSV export, with the export layer separated so XLSX/PDF can be added later.
7. **Permissions**: Admin/Employee with the configurable toggles from the original brief. Demonstrate by switching user and showing the UI change.
8. **Site layout**: render the real string plan / layout drawing (SVG or image) with markers bound to functional locations, coloured by derived status, plus zoom/pan. The design must allow CAD/DXF import later.
9. **Audit log**: append-only, captures actor and timestamp automatically, kept separate from notifications. Notifications follow per-user in-app/email preferences within company rules; email is simulated with an outbox view.

Modules not listed here (e.g. supplier CRM beyond basic contact data) stay minimal. Do not add screens with nothing behind them. A visible control must either work or not be shown.

---

## 5. Verification: what proves it is right (not the builder, not the owner's impression)

The prototype is accepted only when these external checks pass:

1. **Invariant test suite** (`node --test` on `domain/`): referential integrity, derived counts equal raw record counts, every closed WO has codes + labour + note, no cost ever deleted on replacement, every equipment unit sits at ≤1 position at any time, and state transitions reject illegal moves and unauthorised roles.
2. **Scenario suite** (Playwright, run headless): the 10 demonstration scenarios from the original brief, each scripted end to end and asserting on resulting records and KPIs, not just on screens rendering. Also: offline report → reconnect → sync.
3. **Financial reconciliation:** replay the company's real last N months of repairs and invoices through the prototype. Totals per site and per month must match their accounting records to the denar. Any difference must be explained.
4. **Taxonomy coverage:** ≥90% of real historical fault messages and alarms map cleanly to a problem/cause code. Unmapped items are listed and either added to the taxonomy or explained.
5. **Field usability test:** 3–5 of their actual technicians, on their own phones, at a real site, complete scripted tasks (scan inverter, report fault with photo, close a WO with parts). Measure task success, time, and errors, and run a SUS questionnaire. Target: ≥80% unaided success on the core loop.
6. **Physical QR test:** print labels at the specified size on the specified material and scan them in direct sunlight at the intended distance with 3 different phones. Resolution to the correct record must be 100%.
7. **Owner question test:** the owner asks their 5 questions from Phase 1 and gets answers from the Reports screen that match what they would have computed by hand from their spreadsheets.
8. **Language review:** a native Macedonian speaker from the trade signs off on the `mk` catalogue.
9. **Accessibility:** automated axe-core scan with zero serious violations, plus a manual check of keyboard navigation and contrast (WCAG 2.2 AA), including the sunlight-contrast theme.

Report results as a table: check, result, evidence (file/test name/screenshot), and open issues.

---

## 6. Explicit non-goals for V1
- Live production monitoring, SCADA, or energy dashboards. If the mock-up shows MW, uptime, CO₂, or weather, remove them.
- Multi-tenant SaaS concerns (billing, tenant isolation). Keep the repository layer clean enough to add them later.
- Real email or SMS delivery, and real authentication. Both are simulated behind interfaces.

## 7. Output order
1. `docs/gaps.md` and the list of artefacts requested → wait for inputs.
2. `docs/domain-model.md` → approval.
3. `docs/service-blueprint.md` plus wireframes → approval.
4. Prototype, built core loop first, with tests written alongside the `domain/` layer.
5. `docs/verification-report.md` covering every check in §5.
