# V4 final report (production readiness & acceptance)

## Classification
- **READY** (works in browser, tested): multi-site overview, workload, approvals, incidents/downtime, warranty, condition data (manual + file import), reliability, QR, offline app shell, parts compatibility, replenishment (draft orders), financial reports, data quality, local monitoring, file-based integration, readiness page.
- **INTEGRATION REQUIRED**: live telemetry, automatic supplier ordering, external connectors (inverter platform, SCADA, weather, accounting, notifications, external CMMS).
- **BLOCKED (needs server)**: server-side permission enforcement, multi-device sync and conflict resolution, authenticated external API.
- **FUTURE**: REST API (`API.md`).

## Verification (evidence)
- `npm test`: 406+ domain/unit tests pass. E2E: per-phase specs (overview, incidents, QR, offline, data quality, integrations) pass; full suite run at the end — see commit message / session report for the result.
- Permission matrix for V4 actions (`v418-security`), recovery drill (`v419-recovery`), scenarios (`v421-scenarios`).

## Known limitations
- Single-device data; devtools can alter local store (permissions enforced in browser only).
- Macedonian V4 text written without native review.
- No automatic backups; keep backup files off-device.
- Manual-only data: no fabricated telemetry, limits, or costs anywhere.

## Operational procedures
Backup/recovery: `BACKUP_DR.md`. Security: `SECURITY.md`. Deploy: Netlify static site (`npm run build`), SW precache generated at build.
