# Production backend plan (closes "browser-only" gaps)

Status: **Phase 1 started 2026-12-11.** Supabase project "SolarPanels" (ref uvcirzqgxiurotiqwneq, eu-west-2). Done: companies, memberships, invitations, QR join with approval, RLS (see `supabase/` in `bojan09/solar_ops`, where this plan is now maintained). Next: auth providers (Google, email via Resend SMTP), then the app.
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
5. **Auth**: Google sign-in and email sign-in (Supabase Auth); the PIN stays as a fast device unlock on top of a session.
   Failed-login limits and lockout server-side. Company membership and roles: see "Accounts and companies" below.
6. **Multi-device**: server is the source of truth. The browser keeps IndexedDB as a cache plus an **outbox** of
   pending actions while offline; on reconnect actions replay through `dispatch`. Each record carries `version`;
   a stale update returns `conflict` and the person sees both values (no silent overwrite).
7. **Backups**: daily database backups (point-in-time recovery on the paid tier) + the existing export/backup format
   for owner-held copies.
8. **Audit**: written by the server inside the same transaction as the change.

## Decided stack (2026-12-08)
Next.js on Vercel, Supabase (Postgres, Auth, Storage, Edge Functions), Tailwind CSS.
- **Email: Resend.** Free plan 100 emails/day, 3,000/month (check Resend's pricing page before launch).
  **Must-do:** connect Resend as Supabase Auth's custom SMTP. Without it, Supabase's built-in mailer only sends to members
  of the Supabase team, 2 emails per hour, so sign-up and invitation emails fail for real users. With custom SMTP the
  default auth-email limit is 30 per hour, adjustable in Auth → Rate Limits. Domain DNS (SPF, DKIM) set up in Resend.
- **EmailJS: not used** (built for contact forms sent from the visitor's browser, not server-sent alerts).
- **Alerts:** web push (installed app) and email at launch. **Viber** later for Owner alerts when a customer asks:
  needs a Rakuten Viber bot contract (about EUR 100 per bot per month, plus bot-initiated message charges) and a
  server webhook. Viber is not SMS; real SMS would be a separate provider.

## Accounts and companies (approved 2026-12-08)
- **Model:** `organizations` (company), `memberships` (user × organization × role × status), `invitations`.
  One person may belong to several companies (e.g. a maintenance contractor serving several owners); the active company
  is chosen after sign-in. Every data row carries `org_id`; RLS allows a row only to active members of that org.
- **Owner:** the first sign-up creates the company and becomes Owner. An Owner can add a second Owner (no lock-out).
- **Joining, primary: QR / link with approval.** The Owner shows a company join QR (or copies the link) for a role
  (Technician or Viewer). The worker scans it, signs in with Google or email, and appears as **"чека одобрување"**
  (status `pending`) with no data access until the Owner approves (or changes the role) in Вработени. Links expire
  (default 7 days) and can be revoked/rotated at any time; each join and approval is audited.
- **Joining, also: email invitation.** Owner enters an email and role; Resend sends a single-use link (7 days). It works
  only when the worker signs in with that same email (Google account email counts). No approval step needed.
- **No open sign-up into a company:** nobody can pick or search for a company to join.
- **Invitations are our own table** (token stored hashed, single-use for email invites, expiry, role, created_by),
  not Supabase's built-in invite, so Google and email sign-in work the same way.
- **Removing a worker:** Owner sets the membership to `removed`; sessions lose access on the next request (RLS).

## Migration steps (estimate)
| Step | Work |
|---|---|
| 1 | Schema + RLS from `js/store/collections.js`; import a V5 backup file into it |
| 2 | Move `dispatch` + actions into an Edge Function; client adapter switches local ↔ remote |
| 3 | Auth: Google + email sign-in, Resend SMTP, companies/memberships/invitations, QR join with approval, session + PIN unlock |
| 4 | Storage for documents/photos; migrate data URLs |
| 5 | Outbox + conflict handling for offline field work |
| 6 | Permission test matrix (`tests/domain/v418-security`) re-run against the API; penetration checks on endpoints |

## Risks
- Offline replay conflicts on work orders edited by two people → version check + visible conflict.
- Large files (DXF, photos) → upload size limits and resumable uploads.
- RLS mistakes → keep the domain capability check as the primary guard and test both.
