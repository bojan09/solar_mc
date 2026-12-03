# Gaps: real artefacts still needed

The V1 prototype runs on **synthetic** data (`js/seed/generate.js`, fixed seed). Each gap below lists the artefact we need from the client, what we assumed in its place, and what changes when the real artefact arrives.

| # | Artefact needed | Current assumption | Impact when real data arrives |
|---|---|---|---|
| 1 | As-built SLD + string plans per site | Strings sized to DC/AC 1.2 with 22 × 550 Wp modules; block/inverter layout auto-generated on a grid | Replace layout coordinates with the drawing; real string lengths change kWp per inverter |
| 2 | Module flash-test lists (serial + Pmax) | Random serials, Pmax 550–555 W; only SK01 tracked at module level | Import real serials for warranty claims; decide per site whether module-level tracking is worth it |
| 3 | Inverter fault/alarm exports (12+ months) | No history yet (M2 generates WO history from assumed failure rates) | Calibrate failure rates per model; seed the failure taxonomy from real alarm codes |
| 4 | Current fault reports (Viber/Excel/paper) | None | Validate the report-a-fault flow and required fields against real messages |
| 5 | Invoices (parts, services, labour) 12–24 months | Labour 1,200 MKD/h; inverter prices 300k–420k MKD; module 6,800 MKD | Financial reconciliation test (spec §10) becomes possible |
| 6 | O&M contract, warranty certificates, RMA history | Warranty 5–12 years by model from commissioning date | Correct warranty end dates; warranty recovery KPI becomes real |
| 7 | Manufacturer service manuals | M3 will use generic intervals | PM templates reflect vendor-specified intervals |
| 8 | Technician shadowing (1 day) | Mobile-first assumptions from industry practice | Service blueprint and field-flow validation |
| 9 | Real employee list and roles | 1 admin, 4 employees (1 inactive), fictional names | Replace users; set permission overrides |
| 10 | Tariff / PPA price | 5,500 MKD/MWh | Lost-energy priority (M2) depends on it |

Fonts load from Google Fonts with system fallbacks. Self-hosting them is a V2 item, needed for full offline use.
