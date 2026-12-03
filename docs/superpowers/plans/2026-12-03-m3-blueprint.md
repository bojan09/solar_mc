# Implementation Plan — M3 Preventive Maintenance & Inspections

Approved 2026-12-03. Detailed tasks: `2026-12-03-m3-pm-inspections.md` and `m3-part1…4`.

## What we are building
- Templates with a schedule per position.
- An evaluator that turns due PM into preventive WOs, with a simulated date for demos.
- Inspections with pass / fail / N/A checklists; failed items become follow-up WOs.
- Seed v4 with 18 months of PM and inspection history.

## Language we agreed on
- **Шаблон за одржување** (PM template): tasks, interval (weekly / monthly / quarterly / 6m / annual), target kind (plant/block/inverter/string), est. hours, permit flag.
- **Распоред** (schedule): template + position + first due date (+ optional default technician).
- **Термин** (occurrence): one due instance; exactly one open per schedule.
- **Следствен налог** (follow-up WO): WO from one failed inspection item, problem code prefilled.
- **Симулиран датум** (simulated date): demo date, forward only.

## Decisions made
1. Schedule has an optional default technician; its WOs are created as assigned and the technician is notified.
2. Inspections can target an individual panel (`module`) as well as site/block/inverter/string.
3. Plan view is a list (due / overdue / upcoming / done / skipped). Calendar comes in V2.8.
4. Permit for PM WOs is controlled per template (`requiresPermit`).
5. Preventive completion requires all tasks ticked, ≥1 labour line and a note ≥40 chars; codes not required.
6. Simulated date: admin button on the PM page plus a warning chip in the top bar while active.
7. Failed inspection default stays `propose_wo` (admin confirms); `auto_wo` and `none` remain settings.
8. Carried from the M3 plan:
   - rolling single occurrence;
   - interval maths computed from the anchor;
   - evaluator idempotent, running on boot, after relevant actions and on demand;
   - fault rule ignores preventive WOs;
   - items snapshotted;
   - recurring inspections deferred to V2.

## Assumptions
- Seed "today" stays 2026-12-03. The browser uses the real date, which is 2026-12-03 in the test environment.
- `pmLeadDays` 7 and `pmGraceDays` 7 are the defaults.

## Risks and edge cases
- **Evaluator on boot runs with the real date.** If tests run on a later date, more WOs appear. E2E selects records by state, not by count.
- **Renumbering seed WOs chronologically.** It changes WO numbers versus v3. Tests reference numbers only through records.
- **Simulated date moved forward then cleared.** The future-dated records stay. Reset demo data removes them (shown in the dialog help).

## Out of scope
- Calendar view.
- Recurring inspections.
- Plans by equipment category.
- Corrective maintenance plans.
- Fault report as a separate record.
- Condition reports.

All of these go to V2.8 / V2.10.

## Implementation steps
1. Domain: dates, WO changes, `pm.js`, `inspections.js`, actions, registration, unit tests (part 1).
2. Seed v4: programme, inspections, renumbering, seed tests (part 2).
3. UI: dictionaries (en + mk), icons, badges, CSS, PM page, apply page, inspections list/detail/template, profile/site tabs, dashboard tiles, WO tasks card, sim chip, boot evaluator (part 3).
4. E2E: scenario 9, scenario 6, templates, bulk apply, mobile (part 4). Close-out: deviations, full test run, push.

## Success criteria
- `npm test` and `npm run test:e2e` pass.
- Scenario 9 runs through the UI: simulated date → preventive WO → checklist → complete → next occurrence.
- Scenario 6 runs through the UI: inspection → fail → proposal → follow-up WO → review.
- All new text is in mk and en; no mobile overflow at 390 px; no console errors.
