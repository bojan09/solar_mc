# V4.18 Security & access validation

Scope: browser-only app (no server). Findings are split by what is verified and what cannot be verified without a server.

## Verified (automated)
- **Permission matrix** (`tests/domain/v418-security.test.js`): every V4 action is classified (Owner-only / technician / self-service / system-only). Technician and viewer are refused on all Owner-only actions through `dispatch`; viewers refused on technician actions; deactivated users refused everywhere; `approval.escalate` runs only for the app scheduler (actor `system`). A new V4 action fails the test until classified.
- V3 matrix (`v314-final`) and role/permission suites still pass; delegated overrides cannot grant `manageKnowledge`.
- Integration status cannot be set to connected/synchronizing/error by hand (`connector_unavailable`).
- Imports validate per row (unknown asset/indicator, bad value, future time); duplicates skipped; file name length bounded; rows capped (5000).
- Failed sign-ins: device-local lock after repeated failures (`js/domain/auth.js`), logged to monitoring.
- No credentials or API keys are stored anywhere (integrations page states this).

## Cannot be verified / BLOCKED without a server
- **Server-side enforcement**: all checks run in the browser at `dispatch`. A person with devtools can read or alter the local store. Direct-endpoint tests (calling APIs without a token, token tampering, cross-tenant access, rate limiting per IP) do not apply: no endpoints exist.
- **Transport/headers**: CSP, HSTS and similar are set by the host (Netlify config), not testable in this repo's unit tests.
- **File uploads**: type/size checks are client-side; content scanning needs a server.

## Recommendation
Before real multi-user production use: add a backend with server-side authentication and capability checks, re-run this matrix against the API, add server rate limiting and upload scanning. Until then treat the app as single-device, trusted-users.
