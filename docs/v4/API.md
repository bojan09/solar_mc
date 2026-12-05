# V4.17 API & integration readiness

Status: **FUTURE CAPABILITY / BLOCKED (needs server)**. The app is browser-only; no HTTP API exists and no credentials are stored.
What works today: file import of condition readings (`#/integrations`, action `integration.importFile`).

## Intended REST contract (not implemented)
Base `/api/v1`, bearer token per integration, JSON, ISO-8601 UTC times, pagination `?page&per_page`, error `{code, message}`.
Resources: `sites`, `equipment`, `workorders`, `parts`, `measurements` (POST idempotent by asset+indicator+time), `incidents`.
Roles map 1:1 to the three app roles (Owner / Technician / Viewer); token scope never exceeds the issuing role.
Prerequisites: server-side auth, per-integration secrets in a vault, rate limiting, audit log, webhook signing, TLS.

## Connector categories
monitoring_file = OPERATIONAL (file). Inverter platform, energy monitoring, weather, IoT, PLC/SCADA, external CMMS, accounting, notification service = INTEGRATION REQUIRED. Statuses connected / synchronizing / error cannot be set by hand (`connector_unavailable`).
