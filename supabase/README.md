# SolarOps database (Supabase project "SolarPanels", ref uvcirzqgxiurotiqwneq, region eu-west-2)

Migrations in `migrations/` are applied to the project in order; file names match the versions recorded in Supabase.

| Version | What |
|---|---|
| 20261211114820 tenancy_core | Companies, profiles, memberships, invitations; QR/link join with Owner approval; email invitations; RLS on every table; API exposure is opt-in (no default grants) |
| 20261211114907 tenancy_fk_indexes | Indexes on foreign keys to auth.users |
| 20261211115715 pending_org_name_and_profile_email | Applicants waiting for approval see the company name; profiles keep the account email (read-only copy, synced) so Owners recognise applicants |

## Tests
`tests/tenancy_core.test.sql` checks access rules with fictitious users. Run it inside a transaction and roll back:
`begin; <file contents>; rollback;` (SQL editor or MCP `execute_sql`). It raises an exception on the first failed rule.

## Functions the app calls (RPC, signed-in users only)
- `create_organization(p_name)` → the caller becomes Owner.
- `create_invitation(p_org, p_kind 'email'|'link', p_role, p_email, p_days = 7, p_max_uses)` → Owner only; returns the token once (only its SHA-256 hash is stored). Links can't grant Owner.
- `accept_invitation(p_token)` → email invitation: account email must match, becomes active; link/QR: pending until an Owner approves (`memberships.status = 'active'`).
