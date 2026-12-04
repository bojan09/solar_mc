# V2.5 P1 — Existing project audit

Source: code review of the repository at commit `195ef6f` (2026-12-04).

## Requirement mapping

| Prompt area | State today | Gap |
|---|---|---|
| Hierarchy Site → Block → Inverter → MPPT → String → Panel | Done (V2.3–V2.4; 4,400 modules in seed) | Scale test with 20k+ panels |
| Transformer stations | Transformer is a *device position* (`type_transformer`); inverter → transformer link is an electrical connection | No station list, profile, QR page, associated-inverter view |
| QR | V2.13: PNG, PDF labels, bulk, print, permission-gated | Station pages |
| Diagrams | V2.14 document library, DXF viewer, multi-asset links | Equipment hotspots on a diagram; maintenance info beside them |
| Import | Wizard: xlsx and csv, mapping, preview, duplicates, error CSV (`units`, `structure`) | Station, bulk update, relationship kinds; atomic apply to verify |
| Export | Scattered CSV downloads (costs, stock, import reports) — ungated, unlogged | xlsx writer, filtered exports, PDF reports, export module |
| Backup / restore | none | everything |
| Import & Export History | per-import records (`imports`) | unified append-only operations log |
| Permissions | capability matrix, per-user overrides, 7 roles | reduce to 3 roles; new caps |
| Offline sync | no service worker | nothing to preserve (V3) |

## Findings
1. Numbering clash with the earlier V2.5 phase (Equipment Register): new work lives in `docs/v25/`, phases P1–P7.
2. No backend: authentication and authorization are browser-side. V2.5 cannot meet "protected against unauthorized access" beyond encryption of backup files at rest.
3. `js/core/pdf.js` only embeds label images. No text PDF exists; Macedonian needs an embedded Cyrillic font.
4. `js/core/xlsx.js` reads only; `js/core/zip.js` writes zip (basis for an xlsx writer and the backup file).
5. Roles are stored per organisation in `org.settings.roles`; users carry `role` and `permOverrides`; documents carry `roles` access lists; notification rules are keyed by role.
