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
- E2E: full suite run after each phase. Final V5 build: 181/181 pass (phase 6 build: 177/177).
- Layout audit: every route as Owner in Macedonian at 390, 768 and 1024 px — no page overflow or clipped labels after fixes.
- Translation audit: en and mk key sets identical; no hardcoded English UI sentences found by scan.

## Gaps closed after the first V5 report
- **Work order header** now uses the standard page head (title, identity + status line, actions with "More").
- **One filter pattern**: quick-view chips above, then a single filter bar fused to the list (same look as the table toolbar).
- **Dark mode** contrast audited on key screens (WCAG AA): fixed notification counters and the account avatar. **Landscape phone** (844×390) audited: no overflow; compact search now also on tablets/landscape.
- **FusionSolar**: recognition follows Huawei's documented SmartPVMS "Export Basic Info" device file (Device Management) and its "Device Name_New" column; needs only a device-name and a serial (SN/ESN) column. The full header list is not published, so a real export is still the final check.
- **PDF contents are read** when the PDF contains text: codes and serial numbers are matched to the register and the drawing is linked to the matched equipment on attach; unknown serial-like values are listed for review, never created. Scanned (image) PDFs are reported as such.
- **Server enforcement / multi-device**: production plan in `BACKEND_PLAN.md` (not built — browser-only prototype by agreement).

## Remaining limits
- Browser-only until the backend is built: permissions enforced in the browser; data per device; no automatic backups.
- Scanned PDFs (images) cannot be read (no OCR); FusionSolar headers unverified against a real file.
- Reports keep their own parameter panels (costs, reliability, export) — intentionally different from list filters.
