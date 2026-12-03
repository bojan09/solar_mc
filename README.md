# SolarOps — Solar O&M prototype (V1)

An interactive prototype of an asset and maintenance management system for a solar operator. All data is **synthetic**: it is generated deterministically in the browser and stored in IndexedDB. Use "Reset demo data" in the user menu to restore it.

## Run locally

Requires Node 22+. There are no dependencies to install.

```bash
npm run serve        # http://localhost:5173
npm test             # domain/unit tests
npm run test:e2e     # browser scenarios (Playwright)
```

## Deploy (Netlify)

Netlify reads `netlify.toml`:
- Build command: `node tools/build.mjs`. It copies `index.html`, `css/` and `js/` into `dist/`. Docs, tests and tools are not published.
- Publish directory: `dist`
- Headers: Content-Security-Policy, `nosniff`, camera allowed only for this site (used by QR scanning), `noindex` (the site holds synthetic data), and revalidation on every load so each new deploy appears immediately.

Steps:
1. In Netlify, choose **Add new site → Import an existing project → GitHub**, then pick `bojan09/solar_mc` and the production branch.
2. Leave the build settings empty. `netlify.toml` provides them.
3. Deploy. QR labels encode the site address (`https://<site>/#/q/<id>`), so set the final domain **before** printing any labels.

Camera scanning needs HTTPS, which Netlify provides by default.

## Structure

| Path | Purpose |
|---|---|
| `js/domain/` | Pure business rules: hierarchy, permissions, work orders, approvals, warranty, lifecycle, QR. No DOM access. |
| `js/store/` | Repository (in-memory cache plus IndexedDB adapter) |
| `js/seed/` | Deterministic synthetic data generator |
| `js/ui/` | Shell, router, components and views |
| `js/i18n/` | English and Macedonian dictionaries |
| `docs/` | Prompt, design spec, implementation plans, gaps register |
