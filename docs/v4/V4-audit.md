# V4 audit (V2 + V3 state, 2026-12-05)

## Current state [Certain: measured]
- ~26,400 lines of dependency-free ES modules, 46 domain modules, 141 registered actions, 365 unit tests, ~165 E2E tests (full run green after V3), IndexedDB schema 28, DB version 17.
- Static site on Netlify (CSP `connect-src 'self'`): no server, no API, no database other than the browser's IndexedDB. Sign-in is a demo PIN checked in the browser.
- One write path (`dispatch`): capability check, validation, apply, audit, notifications. Repository interface is already swappable (memory cache + adapter).
- Own writers/readers: xlsx, PDF with Cyrillic fonts, zip, AES-GCM, hash-chained operation and backup logs, verified encrypted backups with restore, integrity checker.

## V4 coverage matrix
| Phase | Exists today | Gap |
|---|---|---|
| 4.3 Multi-site overview | Dashboard, plant list, plant summary (DC/AC from equipment) | One cross-plant overview with filters (plant, category, status, maintenance status, dates) and drill-down |
| 4.4 Scheduling | PM plans, calendar, occurrences, assignment | Technician workload view, conflicts, corrective planning view, priorities |
| 4.5 Approvals | Equipment-change approvals (request, decide, history) | Configurable workflows (WO, completion review, expense, incident), escalation |
| 4.6 Downtime/incidents | Faults, status history, WO times | No incident or downtime records; downtime not first-class |
| 4.7 Lifecycle/warranty | Lifecycle timeline, warranty claims, expiry alerts, replacement history | Warranty provider and documents, expired report, replacement planning |
| 4.8 Condition-based | None | Indicators, measurements, thresholds, links to WOs; no fake telemetry |
| 4.9 Reliability | MTBF/MTTR with sources and minimum sample | Filters (manufacturer, model, asset, dates), drill-down, documented method |
| 4.10 QR | Asset-ID QR, labels, scan, replacement-safe, requires sign-in | Mostly done: verify and harden |
| 4.11 Offline technician | App runs from local store on one device | No queue, sync status or multi-device model |
| 4.12 Sync/conflicts | None | Needs a server as source of truth |
| 4.13 Parts compatibility | Parts with model links | Confirmed vs unconfirmed compatibility, replacement references |
| 4.14 Replenishment | Stock, minimums, alerts, suppliers, POs | Replenishment and purchase requests, valuation, consumption reports |
| 4.15 Reporting | Costs, reliability, exports, PDFs | Preventive vs corrective, compliance, comparisons, estimate vs actual labelling |
| 4.16 Data quality | Integrity checker (no UI) | Owner dashboard, severity, resolution status, history |
| 4.17 API/integrations | CSV/Excel import and export only | No API, credentials, connection status |
| 4.18 Security | Capability checks at dispatch, tested | **No server: backend/API/database/file-storage enforcement (§3.4) cannot exist** |
| 4.19 Backup/DR | Verified encrypted backups, restore, retention | Scheduling, documented RPO/RTO, recovery test log |
| 4.20 Monitoring | Audit log, ops history | Error log, performance, failure counters |
| 4.21/4.22 | Strong test base | Scenario suite, documents, acceptance |

## The decisive finding
Requirements that need a real server and cannot be honestly met in the browser: §3.4 backend/DB/file-storage enforcement, 4.11–4.12 multi-device offline sync, 4.17 API with secure authentication and secrets, 4.18 direct-request testing, 4.20 API timing/availability. The prompt's own classification (READY / INTEGRATION REQUIRED / FUTURE / BLOCKED) allows saying so, but §3.4 and "real database-backed" push toward a real backend.

## Risks
- Backend retrofit touches the store, auth and file handling; the repository and dispatch layering limits the blast radius.
- Seven phases (4.3–4.10, 4.13–4.16) are independent of the server and low risk.
- Macedonian content is still unreviewed by a native speaker.
