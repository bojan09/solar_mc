# V4.19 Backup & disaster recovery

## What exists (verified)
- Owner creates a backup from `#/backups`: ZIP (or encrypted `.sobk` with passphrase), SHA-256 per collection, schema version, app version. All collections except generated files, stored copies and the backup log are included — **including every V4 collection** (test `v419-recovery`).
- Verification before restore: structure, hashes, schema migration to current version, integrity check. Restore shows a per-collection diff (added/changed/removed); audit/operations logs are kept and get the restore appended.
- Backup age is shown on `#/system` (monitoring). Older than the Owner's threshold → warning.
- Recovery drill automated: backup → verify → load into empty store → counts equal, integrity clean, diff empty.

## Targets (honest)
- **RPO** = time since the last backup the Owner made. No automatic server-side copy exists: browser-only app cannot back up itself while closed.
- **RTO** = minutes: open app, `#/backups` → restore the file. Needs the backup file stored outside the browser.

## Procedure
1. Weekly (or after major changes): Owner → Backups → create (encrypted if the file leaves the office). Store 2 copies on different media.
2. Before any app upgrade: create a backup first.
3. Recovery: new/empty browser profile → sign in as Owner → Backups → choose file → review diff → restore → check `#/data-quality` and `#/system`.
4. Lost device with no backup file = data lost. IndexedDB is device-local.

## Not available without a server
Scheduled automatic backups, off-device replication, point-in-time recovery, multi-device failover.
