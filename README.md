# SolarOps — Solar O&M prototype (V3.0)

> This repo is the **demo**. The production app (Next.js + Supabase) lives in [`bojan09/solar_ops`](https://github.com/bojan09/solar_ops).

An interactive prototype of an asset and maintenance management system for a solar operator. All data is **synthetic**: it is generated deterministically in the browser and stored in IndexedDB. An administrator can use "Reset demo data" in the user menu to restore it.

**Sign-in (prototype):** choose an employee and enter the demo PIN `1234`. PINs are stored only as salted SHA-256 hashes, and each user can change their PIN from the user menu. This is not a security boundary: the prototype has no server, and production replaces it with real authentication (`docs/v2/V2_ASSESSMENT.md` §8).

**Language:** Macedonian is the default; English can be selected on the sign-in screen or in the top bar.

## Run locally

Requires Node 22+. There are no dependencies to install.

```bash
npm run serve        # http://localhost:5173
npm test             # domain/unit tests (300+)
npm run test:e2e     # browser scenarios (Playwright, about 15 minutes)
```

## Deploy (Netlify)

Netlify reads `netlify.toml`:
- Build command: `node tools/build.mjs`. It copies `index.html`, `css/`, `fonts/` and `js/` into `dist/`. Docs, tests and tools are not published.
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
| `js/store/` | Repository (in-memory cache plus IndexedDB adapter) and ordered schema migrations (`migrations.js`) |
| `js/seed/` | Deterministic synthetic data generator |
| `js/ui/` | Shell, router, components and views |
| `js/i18n/` | English and Macedonian dictionaries |
| `js/core/` | Dependency-free building blocks: CSV, xlsx reader and writer, zip reader and writer, PDF writer with embedded fonts, TrueType reader, DXF reader, AES-GCM wrapper, SHA-256 |
| `js/content/` | Starter documentation (31 articles in Macedonian and English), learning paths, assessments and screen-to-help mapping, imported as data |
| `js/training/` | Training sandbox (isolated in-memory copy of the synthetic data) and the practical exercises |
| `fonts/` | Liberation Sans (SIL OFL 1.1) used by PDF reports; loaded only when a PDF is generated |
| `docs/` | Prompts (V1, V2, V2.5), design spec, implementation plans, V2 and V2.5 assessments, phase blueprints, final reports, gaps register |

## V3.0 in one page

V3.0 adds an onboarding, knowledge and training platform inside the same app (`docs/v3/V3_FINAL_REPORT.md` has the full account, `docs/v3/TECHNICAL.md` the architecture):

- **Landing and sign-in:** a real product page (screens generated from the app) in front of the sign-in.
- **Onboarding** (`#/onboarding`): role-based steps with saved progress; the Owner sees the team's progress.
- **Guided tours** (`#/tours`): spotlight walkthroughs of real screens, per role, with saved completion.
- **Help and manuals** (`#/kb`): 31 articles in Macedonian and English (employee manuals, a Viewer manual, an Owner-only Owner manual, FAQ, troubleshooting), local search with highlighting, quick answers, PDF per article or manual.
- **Contextual help:** a help button and menu section on every screen, linked to the right article for the person's role.
- **Documentation management** (`#/knowledge`, Owner): drafts, immutable published versions, restore, images, tags, translation fallback, "may need updating" flags when a feature changes, reader feedback.
- **Training Academy** (`#/academy`): role learning paths with locking, reading and tour lessons, **hands-on exercises in an isolated training sandbox**, graded assessments, certificates (PDF), Owner assignments and a learning dashboard with gated Excel/CSV export (no scoring).
- **Support and news** (`#/support`, `#/news`): requests to the Owner with a thread, release notes and announcements with unread counts.
- **Permissions:** the Technician is narrowed to maintenance work (no equipment, plan or library changes); documentation and training management are Owner-only and cannot be delegated.

Known limit: still no backend. Permissions are enforced in the browser at the single write path and tested there; someone with developer tools can read or alter the local store. The Macedonian text was written by the assistant and needs review by a native speaker.

## V2.5 in one page

V2.5 adds, on top of V2 (`docs/v25/V25_FINAL_REPORT.md` has the full account):

- **Three roles:** Owner (everything), Technician (maintenance work), Viewer (read-only). The Owner controls every capability per role or person.
- **Transformer stations** (`#/stations`): list, profile with associated inverters, maintenance, documents, history and a permanent QR code.
- **Electrical diagrams:** images and DXF drawings open in an in-app viewer with equipment markers that open real records and show maintenance state; PDFs list equipment references.
- **Import:** equipment, structure, DXF layouts, transformer stations, technical updates and inverter-to-station links, all with preview and all-or-nothing apply.
- **Data export** (`#/export`): Excel and CSV of 13 datasets with filters and relationships; PDF reports in Macedonian and English.
- **Backup and restore** (`#/backups`): verified, optionally encrypted backups, Owner-only restore with a safety backup.
- **Histories:** Import & Export History (`#/history`), Backup History (inside `#/backups`) and the application audit log, kept apart and append-only.

Known limit: there is still no backend. Data, sign-in and every permission check live in the browser. See `docs/v25/TECHNICAL.md` for the security model and the work needed before real use.
