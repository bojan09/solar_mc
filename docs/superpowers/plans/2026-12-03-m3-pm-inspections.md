# M3 Preventive Maintenance and Inspections — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add planned work to the maintenance loop. Templates, schedules and a date-driven evaluator turn planned maintenance into preventive work orders. Inspections with pass/fail/N/A checklists turn failures into follow-up work orders. The demo data gets 18 months of both, so costs and KPIs in M5 have real preventive figures.

**Architecture:**
- Two new pure domain modules:
  - `js/domain/pm.js`: interval maths, occurrence status, compliance, and the evaluator planner `planPm`.
  - `js/domain/inspections.js`: gaps, failed items and status helpers.
- Actions go through the existing dispatcher, in `js/domain/actions/pm.js` and `js/domain/actions/inspections.js`.
- **Who runs the evaluator:** the evaluator (`pm.evaluate`) is the single owner of the occurrence lifecycle. It runs:
  - at boot, as a system actor;
  - after any action that can change it (`pm.apply`, `pm.scheduleSet`, `pm.skip`, `pmTemplate.update`, `wo.transition`, `sim.setDate`), via a bus hook in `app.js`;
  - on demand, from "Run check now".
- **What actions leave behind:** completing a work order marks its occurrence `done`; cancelling it marks the occurrence `skipped`. The next evaluator run then creates the next occurrence.
- **Seed v4** adds the programme (`js/seed/maintenance.js`) and inspections (`js/seed/inspections.js`). It then renumbers all work orders chronologically, so numbers still follow time.

**Tech stack:** unchanged. Vanilla ES modules, IndexedDB, node:test and Playwright.

**Parts:**
- `m3-part1-domain.md`: domain tasks with full code. It was executed as written, plus the deviations below.
- Parts 2–4 (seed, UI, e2e) were implemented directly from the approved blueprint (`2026-12-03-m3-blueprint.md`):
  - seed: `js/seed/maintenance.js`, `js/seed/inspections.js`, renumbering in `js/seed/history.js`;
  - UI: `js/ui/views/{pm,pmApply,inspections,inspection,insTemplate}.js`, `components/pmBadges.js`, `i18n/{en,mk}-m3.js`;
  - tests: `tests/domain/seed-m3.test.js`, `tests/e2e/m3-pm-inspections.test.js`.

## Decisions (and where they depart from the spec)

| # | Decision | Why |
|---|---|---|
| 1 | **Rolling single occurrence:** each active schedule has exactly one open occurrence. The next due date is `anchor + k × interval` (computed from the anchor, so month-end dates never drift). It is always the first such date after the previous occurrence's due date. | No pile-up of overdue duplicates. A missed PM shows as one overdue item, as it does in practice. |
| 2 | **Intervals** are `{n, unit: week\|month}`, with presets weekly, monthly, quarterly, semi-annual and annual. Arbitrary day counts and model filters (`appliesTo` model IDs) are dropped. Templates target a position kind (site, block, inverter or string). | YAGNI. Every real plan in the gaps register is calendar-based. |
| 3 | **Evaluator idempotent and planner pure:** `planPm(ctx, today)` returns writes; the seed is generated so evaluating it on its own date is a no-op (tested). | The evaluator can run on every boot without side effects. |
| 4 | **The permit covers all field work.** It applies to corrective, preventive and inspection-follow-up WOs. Each PM template has a `requiresPermit` flag (a walk-down needs none). The spec said corrective only. | Safety. Filter changes and retorquing are done on isolated equipment. |
| 5 | **Preventive completion** requires every task ticked, at least one labour line and a note of at least 40 characters. Failure codes and findings are optional. | Problem/cause/remedy codes have no meaning for planned work. |
| 6 | **The fault rule ignores open preventive WOs.** Reporting a fault on an inverter with a planned service still runs `faultRule`. | Previously an open PM WO would have answered "existing" and swallowed a real fault. |
| 7 | **One follow-up WO per failed inspection item**, prefilled with that item's `failProblemCode`. Inspection items are snapshotted at creation, as PM tasks are on the WO. | Correct coding per defect; history survives template edits. |
| 8 | **Recurring inspections are deferred to V2.** Inspections are created and assigned manually. A V2 PM template could point at an inspection template, so the same evaluator would schedule inspections. | Keeps M3 to one scheduler. |
| 9 | **The simulated date only moves forward**; clearing it returns to the real date. Records created "in the future" stay; Reset demo data removes them. | Predictable demo with no time travel backwards. |
| 10 | **Permissions:** templates, schedules, skip and the simulated date need `configure` (admin). Creating/reviewing inspections needs `assignWO`. Answering/submitting needs `updateWO` and being the assignee (or admin). Creating a PM WO early and follow-up WOs need `createWO`. Inspection photos need `uploadInspectionReports`. | Reuses the existing matrix. No new settings needed. |

## Exit criteria
- `npm test` passes, covering:
  - interval maths, evaluator rules (create_wo / remind / none), lifecycle (complete → done → next, cancel → skipped), guards and compliance;
  - inspections (assignee-only answers, submit gaps, the three failed rules, follow-ups, review);
  - seed v4 invariants: one open occurrence per schedule, the evaluator is a no-op, chronological numbering, follow-ups for every historic failure.
- `npm run test:e2e` passes, including:
  - scenario 9: the simulated date makes PM due and creates a preventive WO, which is completed through its checklist;
  - scenario 6: a failed inspection leads to a proposed follow-up WO, which the admin creates;
  - template editing and bulk apply;
  - the mobile inspection form with no overflow.

## Deviations found during execution (2026-12-03)
- **Blueprint decision 1:**
  - Schedules carry `assigneeId`.
  - New action `pm.scheduleAssign`; `pm.apply` accepts `assigneeId`.
  - The evaluator creates the WO as assigned and notifies the technician.
  - A deactivated technician is ignored.
- **Blueprint decision 2:** `module` added to `INS_TARGET_KINDS` (panel-level inspections).
- **Seed version:** 5, because v4 was taken by the interim Macedonian/documents change. All seed text is in Macedonian.
- **Seed volume:** 260 WOs (95 corrective, 152 preventive, 13 inspection follow-ups), 104 schedules, 34 inspections.
- **Inspection detail:** the result counts moved into the details card (the separate results card was mostly empty).
- **Labels:** the sidebar label is "Одржување"; the page title stays "Превентивно одржување"; the compliance tile label is shortened.
- **Preventive WO page:** hides the estimated-loss row; the details card links to the schedule (PM) or the inspection (follow-up).
- **Side fix requested by the client:** stand-alone cards get the same vertical gap as grids. The Fleetio-style redesign is planned in V2.1 / V2.9 (`docs/v2/V2_ASSESSMENT.md` §9).
