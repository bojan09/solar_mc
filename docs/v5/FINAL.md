# V5 final report — UI/UX redesign

## Outcome
V5 keeps the full V4 scope (no route removed, three roles, browser-only) and changes how it is found and used. Success measure from the brief: how easily the right feature is found — not how many are visible.

## Decisions (with reason)
- **Three roles kept** (Owner, Technician, Viewer) — the user chose this; V5 "Employee" = Technician.
- **Approval after phase 1**, then phase-by-phase pushes — per the user.
- **Light theme default** — brief §3; dark and sunlight remain as options.
- **Six sidebar areas + Administration in the user menu** — brief §5; 42 menu entries before → 6 areas (≈27 links, folded), admin tools in a hub.
- **"More" menus for actions/tabs** instead of removing them — progressive disclosure without losing functions.
- **Generated layout drawing** (DXF) per site — the seeded diagrams were PDFs (no markers possible); drawn only from recorded blocks/inverters and labelled "not a survey drawing".
- **PDF import = reference only** — a browser cannot reliably extract equipment from a PDF; the UI says so.
- **FusionSolar** recognised by column names [assumption: Device Name, SN/ESN, Plant Name; not verified against a real export] and always shown on the mapping step for checking.

## Required journeys (brief §18) — where tested
| # | Journey | Test |
|---|---|---|
| 1 | Dashboard → overdue work order | `e2e/v5-journeys` J1 |
| 2–3 | Site → inverter → connected equipment → panel | `e2e/v5-journeys` J2–J3, `e2e/v5-diagrams`, `e2e/v4-structure` |
| 4–6 | Report fault, create WO, assign, findings, complete with note | `e2e/m2-core-loop` "scenarios 1–3 and 7", `e2e/v218-integration` cross-module journey |
| 7 | Inspection with a failed item | `e2e/m3-pm-inspections` "scenario 6" |
| 8 | Replacement request approved | `e2e/m2-core-loop` "scenarios 4–5" |
| 9 | Import with validation, confirm, created equipment + QR | `e2e/v26-import` unit import, `e2e/v5-import-package` |
| 10 | Export register / site export | `e2e/p4-export` filtered Excel export, export scope preview |
| 11 | Language mk → en → mk, persists | `e2e/v5-journeys` J11, `e2e/smoke` |
| 12 | Role switch, permission-aware menus | `e2e/v5-journeys` J12, `e2e/p6-field` viewer read-only, domain permission matrices |

## Verification
- Unit/domain: 406 pass.
- E2E: full suite run after each phase; results in the session report (see final message). Phase 6 build: 177/177.
- Layout audit: every route as Owner in Macedonian at 390, 768 and 1024 px — no page overflow or clipped labels after fixes.
- Translation audit: en and mk key sets identical; no hardcoded English UI sentences found by scan.

## Known gaps / honest limits
- Work order detail keeps its own field-optimised header (not the generic page head).
- Filters: two patterns remain (chips + selects above the table; selects inside the table toolbar).
- Landscape phone and dark mode not re-audited in V5.
- Browser-only: permissions enforced in the browser; data per device; no automatic backups (see V4 docs).
- FusionSolar column names unverified; PDF content never read.
