# V2 Final Validation Report

**Date:** 2026-12-04
**Scope:** phases V2.1 – V2.18 of `docs/v2/PROMPT_V2.md`.
**Status:** functionally complete as a browser-only prototype. **Not production-ready**: see "Known limits".

## 1. How to verify
- `npm test` — domain and unit tests (236).
- `npm run test:e2e` — browser tests (107, roughly 10 minutes; run it with nothing else editing files).
- Blueprint and completion report per phase: `docs/v2/V2.x-blueprint.md`.

## 2. Final acceptance criteria (PROMPT_V2 §10)

| # | Criterion | Status | Evidence |
|---|---|---|---|
| 1 | Register and manage plants | Done | V2.3; `plants.test.js`, workflow 1 |
| 2 | See what equipment is installed per plant | Done | V2.5 / V2.7; register, plant overview |
| 3 | Count blocks, inverters, strings, panels | Done | `plantSummary`; workflow 1 and 6 |
| 4 | Which inverter belongs to which block | Done | hierarchy; workflow 6 |
| 5 | Which MPPT and strings hold which panels | Done | V2.4 builder, topology views; workflow 6 |
| 6 | Physical locations | Done | V2.4 locations; separate from electrical links |
| 7 | Electrical connections as data | Done | `connections` collection; workflow 4 keeps them on replacement |
| 8 | Navigate without visuals | Done | hierarchy views; `v24-topology` e2e |
| 9 | Upload and associate production visuals | Done | V2.14 library, DXF, multi-asset links (V2.18); workflow 7 |
| 10 | Import large inventories | Done | V2.6 imports |
| 11 | Condition and lifecycle | Done | V2.7 |
| 12 | Plan preventive maintenance | Done | V2.8; workflow 3 |
| 13 | Faults and inspections | Done | V2.10; workflows 2 and 3 |
| 14 | Create, assign, complete work orders | Done | V2.9; workflow 2 |
| 15 | Technicians and schedules | Done | V2.2, V2.8, V2.11 |
| 16 | Spare parts and inventory | Done | V2.12; workflow 5 |
| 17 | QR identification | Done | V2.13 |
| 18 | Equipment documentation | Done | V2.14 |
| 19 | Maintenance history and costs | Done | V2.9 history, V2.16 cost report |
| 20 | Reliability and performance analysis | Partly | V2.17 reliability from work orders. **No production or runtime data exists**, so availability and performance ratios are not provided (by design) |
| 21 | Macedonian and English | Done | key parity tests, static key scan, sweep in both languages |
| 22 | Desktop and mobile workflows | Done | role × route sweep at 1440 px and 390 px, no overflow |

## 3. Validation list (V2.18)

| Item | Evidence |
|---|---|
| Database relationships | `checkIntegrity` (seed clean, run after each workflow, negative test) |
| Permissions | every action declares a capability (guard test); route and menu capabilities exist; sweep checks access against capabilities for 7 roles |
| Data consistency | integrity checker; cost report totals equal work order totals (V2.16 test) |
| Form validation | per-action validation tests in every phase; workflow tests assert refusals leave data unchanged |
| Search and filters | V2.14 library, V2.16 and V2.17 filters (URL-driven) |
| Notifications | V2.15; workflow 2, 3 and 5 assert the alerts |
| Equipment history | workflow 4 (old unit and installations preserved), lifecycle tests |
| Language switching | `smoke`, `docs-mk` and the Macedonian sweep |
| Responsive layouts | sweep at 390 px for every role |
| Mobile workflows | `v211-workbench` e2e (technician on a phone) |
| Error handling | not-found and render-error checks in the sweep; invalid direct links |
| Data persistence | reload test (IndexedDB) |
| Module integration | cross-module journey: fault → work order → part → completion → notification → cost report |

## 4. Issues found and fixed during V2.14 – V2.18
- Documents: titles lost their extension, so a browser test selector went stale (test fixed).
- Notifications bell did not refresh while its popover was open (popover now closes before the action runs).
- Seed notifications broke a test that assumed none existed (test made relative).
- Workflow tests initially failed for wrong test assumptions (work order completion note length, audit action names); no product defects were found by the integrity checker on the seed.

## 5. Synthetic data
The demo data is synthetic (see `docs/gaps.md`): plants, equipment, work-order history, costs, certificates and the demo inbox. Reliability figures are therefore illustrative. Every reliability figure carries a Recorded / Entered / Calculated tag, and thin samples are withheld.

## 6. Known limits
1. **No backend.** Data lives in each browser (IndexedDB). Authentication is a client-side PIN, and every permission check runs in the browser. PROMPT_V2 §8 (backend enforcement, secure file access, sessions) is **not met**. This was agreed for the prototype stage; it is the first thing to build before any real use.
2. Documents are stored as data URLs, limited to 5 MB each.
3. Reliability is calendar-time based; downtime is a work-order estimate.
4. Cost, reliability and integrity checks are computed in the browser and are fine at demo volume only.
5. Fonts load from a CDN with system fallbacks.
6. Notifications are in-app only, and preferences apply at write time.
7. Document links can be added in the UI for positions and units; the domain supports every owner type.

## 7. Recommendation
Next step is the backend (server store, authentication, server-side authorization and file storage) behind the existing `dispatch` action layer, which already centralises every write, capability check, audit entry and notification. The integrity checker and the workflow tests become the acceptance suite for that migration.
