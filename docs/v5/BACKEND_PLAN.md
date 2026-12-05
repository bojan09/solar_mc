# Production backend plan (closes "browser-only" gaps)

Status: **PLAN — not built.** Agreed earlier: the prototype stays browser-only; the backend comes with production.
Goal: server-side permission enforcement, one shared database for all devices, files in object storage, real backups.

## Recommendation: Supabase (Postgres + Auth + Storage + Edge Functions)
Why: the app already has a single write path (`dispatch(name, payload, actor)`: capability check → validate → apply →
audit). That maps 1:1 onto server functions; Postgres Row-Level Security (RLS) gives a second, independent guard.
Alternative considered: a custom Node API + Postgres — more control, more to operate. Choose it only if hosting must be on-premise.

## Architecture
1. **Data**: one Postgres table per collection (positions, equipment, installations, workOrders, faults, inspections,
   documents (metadata), parts, stock movements, approvals, incidents, measurements, audit, …), `org_id` on every row,
   JSONB for flexible specs. Same ids (ULID) as today → existing backups import unchanged.
2. **Writes**: the domain actions (`js/domain/actions/*`) run server-side in one Edge Function `dispatch`
   (they are pure functions of repo + payload + actor today). The browser calls `dispatch` instead of the local one;
   capability check uses the role stored in the database, never the client.
3. **Reads**: RLS policies — Owner: all rows of the org; Technician: all operational rows, no financial columns
   (cost views), no admin tables; Viewer: read-only. Financial data exposed only through views that check `viewCosts`.
4. **Files**: Supabase Storage bucket per org; documents table keeps metadata + object path (no data URLs in the DB).
5. **Auth**: email + password or magic link per person; the PIN stays as a fast device unlock on top of a session.
   Failed-login limits and lockout server-side.
6. **Multi-device**: server is the source of truth. The browser keeps IndexedDB as a cache plus an **outbox** of
   pending actions while offline; on reconnect actions replay through `dispatch`. Each record carries `version`;
   a stale update returns `conflict` and the person sees both values (no silent overwrite).
7. **Backups**: daily database backups (point-in-time recovery on the paid tier) + the existing export/backup format
   for owner-held copies.
8. **Audit**: written by the server inside the same transaction as the change.

## Migration steps (estimate)
| Step | Work |
|---|---|
| 1 | Schema + RLS from `js/store/collections.js`; import a V5 backup file into it |
| 2 | Move `dispatch` + actions into an Edge Function; client adapter switches local ↔ remote |
| 3 | Auth (people from the employees list), session + PIN unlock |
| 4 | Storage for documents/photos; migrate data URLs |
| 5 | Outbox + conflict handling for offline field work |
| 6 | Permission test matrix (`tests/domain/v418-security`) re-run against the API; penetration checks on endpoints |

## Risks
- Offline replay conflicts on work orders edited by two people → version check + visible conflict.
- Large files (DXF, photos) → upload size limits and resumable uploads.
- RLS mistakes → keep the domain capability check as the primary guard and test both.
