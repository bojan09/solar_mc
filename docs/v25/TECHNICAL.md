# V2.5 technical notes

## Data architecture
Collections added in V2.5 (IndexedDB version 10): `operations` (Import & Export History), `opFiles` (retained generated files), `backups` (Backup History), `backupFiles` (stored backup copies). Existing collections gained fields only: documents carry `links` (V2.18) and `hotspots`; equipment types carry `station`; organisation settings carry `backupKeep`; organisation counters carry `op` and `bk`.

A **station** is not a collection: it is a `device` position whose equipment type has `station: true` (the Transformer type). Associated inverters are active AC connections into the station. This keeps maintenance, documents, QR, warranty and history working for stations without a parallel structure.

## Migrations (schema version 16 → 21)
| Version | Change | Reversible |
|---|---|---|
| 17 | Three roles. Retired roles removed from stored settings; users mapped (manager, coordinator, warehouse → technician; management → viewer); document access lists only shrink | No (role mapping). Overrides and history are kept |
| 18 | Transformer type flagged as station type | Yes (additive field) |
| 19 | Documents get `hotspots: []` | Yes (additive field) |
| 20 | Owner receives export and history capabilities | Yes |
| 21 | Owner receives backup capabilities; restore removed from any non-Owner role | Yes |

Migrations run forward only. **Rollback** means restoring a backup taken before the upgrade: create and download a backup (Backup & restore) before deploying a newer version to a browser that holds real data.

## Capabilities added
`exportData`, `exportReports`, `viewOpsHistory`, `createBackup` (grantable) and `restoreBackup` (Owner only; roles and overrides cannot grant it).

## Write path
Every change goes through `dispatch`: capability check, validation, apply, audit, notifications. New actions: `station.register`, `station.associate`, `doc.hotspotAdd|Update|Remove`, `export.record`, `import.stations|updates|links|fail`, `backup.record|verifyRecord|settings|restore`. `pm.evaluate` and `notif.sweep` run only as the system actor.

## Operations and backup logs
Append-only and hash-chained (each record holds the SHA-256 of the previous one). No action edits or deletes them; `verifyChain` reports any edited or removed record. Counters live in the organisation record and survive a restore, so numbers never repeat.

## File formats
- **Excel:** own writer; compressed parts, typed columns, real dates, frozen header, filters. Opened and checked in LibreOffice.
- **PDF:** own writer; Type0 / Identity-H fonts with a ToUnicode map, flate streams. Liberation Sans Regular and Bold are embedded whole (about 430 KB per report).
- **Backup:** zip with `manifest.json` and `data/<collection>.json`; optional wrapper `SOBK1 | salt | iv | AES-256-GCM(zip)` with a PBKDF2-SHA-256 key (310,000 rounds).

## Security model and limits
- Authentication, authorisation, files and logs all live in the browser. A person with developer tools can bypass the interface; tamper evidence is not tamper prevention.
- Backups contain sign-in data (PIN hashes). Encrypt them. Retained export files and stored backup copies live in the browser store and disappear with it.
- The content security policy allows only same-origin scripts and `blob:` objects (diagram PDFs); fonts are fetched from the same origin.
- Production needs a backend: server-side storage, authentication with sessions, authorisation on every operation, file storage with access control, scheduled backups. The `dispatch` layer, the integrity checker and the workflow tests are the acceptance suite for that move.

## Scale
Tested: a plant with 11,400 panels (60 inverters × 190); station overview computed in well under half a second; xlsx of 19,000 rows × 12 columns builds in seconds. Large tables page; the hierarchy expands on demand.
