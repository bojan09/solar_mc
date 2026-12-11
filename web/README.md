# SolarOps web (phase 1b)

Next.js 16 + Supabase app that will replace the IndexedDB prototype (repo root). Phase 1b covers accounts and companies only.

## What works
- Sign-in: Google, or email link / 6-digit code (`/sign-in`, `/auth/callback`).
- Create a company (`create_organization` RPC; creator becomes Owner).
- Join by QR/link (`/join/<token>`) → status *pending* until an Owner approves.
- Email invitation → joins active on first sign-in with that confirmed address.
- Owner team page (`/app/<orgId>/team`): approve/reject, change role, remove, create/revoke invitations.
- Company picker when a person belongs to several companies.
- Macedonian (default) / English via `lang` cookie.

Authorization lives in Postgres RLS and RPCs (`../supabase/migrations`), not in this app.

## Run locally
```bash
cp .env.example .env.local   # public URL + publishable key only
npm ci
npm run dev                  # http://localhost:3000
```
In the cloud sandbox, prefix Node commands with `NODE_USE_ENV_PROXY=1`.

## Checks
```bash
npx tsc --noEmit && npm run lint && npm run build
E2E_PW=... NODE_USE_ENV_PROXY=1 node --test tests/tenancy.e2e.mjs
```
The e2e test needs three password users (`e2e-owner|tech|outsider@solarops.test`) on the target project, and deletes nothing itself — remove its org and users afterwards.

## Deploy (Vercel)
New Vercel project, root directory `web/`. Env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The prototype deploy at the repo root is separate and unaffected.

Supabase dashboard setup: Auth → URL configuration (Site URL + `https://<domain>/auth/callback`), Google provider, custom SMTP (Resend), and `{{ .Token }}` in the magic-link email template for the code fallback.
