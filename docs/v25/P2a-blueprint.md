# Implementation Plan — V2.5 P2a Roles: Owner, Technician, Viewer

**Status:** Approved 2026-12-04 (user: "keep only the ones I provided"; boundary confirmed).

## What we are building
Reduce the role model to three roles and migrate existing data without loss.

## Language
- **Owner:** the existing `admin` role (id kept), shown as Owner / Сопственик. Full access, locked.
- **Technician:** field and maintenance work. Capabilities: view, report faults, edit records, create / update / complete work orders, work-order attachments, photos, inspection reports, manage maintenance plans, upload documents.
- **Viewer:** `view` only.

## Decisions
1. `ROLE_IDS = [admin, technician, viewer]`; `DEFAULT_ROLES` rewritten. Everything else stays Owner-only: assign / cancel / verify work orders, approvals, direct equipment changes, catalogue, import, inventory and purchasing, costs, audit, employees, roles, configuration.
2. Migration v17: per organisation, drop removed roles from `settings.roles` and `settings.notificationRules`; technician gains `managePlans` and `uploadDocs`. Users: `maintenance_manager`, `maintenance_coordinator`, `warehouse_manager` → `technician`; `management` → `viewer`. `permOverrides` are kept. Document `roles` lists drop removed roles (never widened; an empty list means unrestricted, so a list that would become empty becomes `['admin']`).
3. Dispatch alerts (new work orders, submitted inspections, low stock) go to users with `assignWO`, now Owner only.
4. Seed: demo users keep their ids; roles change to technician / viewer; generated history assigns work only to the field technicians (`usr_e*`) so seed figures stay stable. Contract documents are restricted to `['admin']`.
5. Tests rewritten for three roles; the browser sweep covers Owner, Technician, Viewer.

## Risks
- Large test churn (about 50 references). Mitigation: fix by category; run the full suites.
- A migrated technician can no longer assign or verify; the Owner can grant through overrides.
- Restricted documents may become visible to fewer people; never to more.

## Steps
1. permissions.js, migration v17, documents default, seed, i18n.
2. Fix unit tests; fix browser tests.
3. Completion report; commit; push.

## Success criteria
- Only three roles in the UI, matrix and sign-in list.
- Migration leaves no user on a removed role; no document becomes more visible.
- `npm test` and `npm run test:e2e` pass.

## Completion report (2026-12-04)

**Implemented**
- Roles reduced to Owner (`admin`), Technician, Viewer. Technician gained plan management and document upload; everything else stays Owner-only. Retired roles listed in `RETIRED_ROLES`.
- Migration v17: removes retired roles and their notification rules, maps users (`maintenance_manager`, `maintenance_coordinator`, `warehouse_manager` → technician; `management` → viewer), keeps per-user overrides, shrinks document access lists (an emptied list becomes owner-only).
- Document access: `['admin']` alone now means owner-only (before, the owner was stripped from every list, which would have turned an owner-only list into "everyone"). Contracts default to owner-only. The access checkboxes now include Owner.
- Seed v19: demo users keep their ids with new roles; generated history assigns work only to the field technicians so figures stay stable.
- Dispatcher alerts (new work orders, submitted inspections, low stock, critical faults) reach the Owner only, because only the Owner holds `assignWO`.

**Tested**
- 236 unit tests and 99 browser tests (the browser sweep now covers three roles). Tests that used the removed roles were rewritten; tests that asserted "technician cannot upload or manage plans" now use the viewer.

**Known limits**
- The former management, manager, coordinator and warehouse users are now Technician or Viewer; the Owner re-grants extras per person through overrides.
- Equipment approvals and four-eyes verification need the Owner as the second person.
