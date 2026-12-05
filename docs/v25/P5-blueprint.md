# Implementation Plan — V2.5 P5 Backup, Restore and History

**Status:** Approved for execution 2026-12-04 (decisions from the phase plan).

## What we are building
Complete database backup and restore, verification, retention, and the two history screens (Import & Export History, Database Backup History), kept as separate systems next to the application audit log.

## Language
- **Backup:** one zip with `manifest.json` (versions, counts, SHA-256 per collection) and one JSON file per collection. Attachments are inside their records (data URLs), so they travel with the data. Generated export files, stored backup copies and the backup log itself are not part of a backup.
- **Verified:** the file was re-read from its own bytes, every collection matched its hash and count, the data loaded into a scratch store, was brought to the current version and passed the integrity checks, attachments were present and an active Owner exists. **Restorable, findings:** the file is intact and loads, but the data inside has integrity findings (a safety copy of a damaged system is still a valid rollback source).
- **Three systems:** Application Audit Log (existing), Import & Export History (`operations`), Backup History (`backups`). All are append-only and hash-chained; their counters survive a restore so numbers never repeat.

## Decisions
1. Optional passphrase encryption (PBKDF2-SHA-256, 310,000 rounds, AES-256-GCM, whole zip); without the passphrase the file cannot be read.
2. Stored copies: newest 3 by default (0–10 configurable by the Owner), up to 30 MB each; history records stay when a copy is removed.
3. Restore: Owner only (`restoreBackup` cannot be granted to a role or person), PIN, typed confirmation, a restorable safety backup of the current data created in the last 15 minutes, a change summary before confirming, refusal when the backup would remove the Owner's own access or has no active Owner, refusal of a newer data version, automatic migration of an older one. Application data is replaced; the audit log, operations and backup history are kept and get the restore appended.
4. Backup creation can be granted (`createBackup`); history needs `viewOpsHistory`.
5. Pages `#/backups` (create, check, restore, retention, backup history), `#/backups/:id`, `#/history` (filters, chain status), `#/history/:id` (all fields, counts, retained file, error report, record integrity).
6. Out of scope: scheduled or automatic backups, server-side storage, incremental backups, restoring a single collection.

## Risks
- Everything is in the browser: the Owner can bypass the interface and stored copies disappear with browser data. Download the file to keep it elsewhere; encrypt it.
- Memory: stored copies live in the in-memory store; hence the small default retention.
- A backup contains sign-in data (PIN hashes). The page says so and recommends a passphrase.

## Steps
1. File format, zip reader, encryption, verification (done in step 1).
2. Backup history, record / verify / settings / restore actions, capabilities, migration v21.
3. Pages, navigation, translations, tests; completion report.

## Success criteria
- A backup verifies from its own file; damage, truncation, wrong passphrase, foreign files and newer versions are detected.
- A restore brings back data, relationships and history, keeps the logs, and can be undone from its safety backup.
- Restore is refused for anyone but the Owner, with a wrong PIN, without confirmation or without a recent safety backup.

## Completion report (2026-12-05)

**Implemented**
- **Backup file:** manifest plus 34 collection files, compressed; about 0.8 MB for the demo data. Own zip reader and writer, own AES-GCM passphrase wrapper.
- **Verification:** eight checks (file, hashes, counts, supported version, migration, integrity, attachments, Owner). It runs on the bytes just produced, so a backup is never reported verified from memory; later checks of stored copies or uploaded files are appended to the history without rewriting the original record.
- **Backup History** (own collection, hash-chained, append-only): backups, checks and restores with user, role, time, file, size, protection, record counts, checklist, safety backup link and restore counts. `#/backups` lists backups with status, copy availability, download, check and restore; `#/backups/:id` shows the record and its checks.
- **Retention:** newest N stored copies; removed copies are shown as removed; history is never purged.
- **Restore:** replaces the application data after the safeguards above; the audit log, Import & Export History and Backup History are kept and extended; operation and backup counters stay so numbers never repeat; the restore record links its source and safety backup.
- **Import & Export History** `#/history` (permission `viewOpsHistory`): filters by type, status, user and date; chain status banner; detail page with operation ID, user and role, original and generated file names, format, plants, blocks, categories, datasets, filters, counts, errors with a CSV error report, re-download of the retained file or the reason it is gone, and the record's own integrity.
- **Permissions:** `createBackup` (grantable), `restoreBackup` (Owner only, refused by the role and override actions and ignored if present), `viewOpsHistory`; migration v21.

**Tested**
- Unit tests (291): zip reader, encryption, backup coverage, verification of good, damaged, truncated, tampered, foreign and newer files, migration of an older backup, scratch-store restorability (relationships, history, attachments), retention, chain tamper detection, permissions, every restore refusal and a full restore (data, links, logs, numbering, rollback source).
- Browser: create and list, passphrase flows, restore with PIN and safety backup, upload restore with damaged and foreign files, technician and viewer limits, history filters and detail, error report, tamper flag, phone layout. 40 related earlier browser tests re-ran green.

**Known limits**
- Browser-only: stored copies and the logs live in the browser store; the hash chain makes tampering detectable, not impossible; a determined Owner can bypass the interface.
- The Owner PIN is the only restore credential (prototype authentication).
- Backups are manual; there is no schedule.
