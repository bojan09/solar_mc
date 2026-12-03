# M1 Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A navigable, bilingual, themed prototype shell running on a deterministic synthetic fleet. It covers the dashboard, sites, blocks, the equipment list, position and unit profiles, status changes recorded in the audit log, and the activity log.

**Architecture:**
- Vanilla ES modules with no build step.
- `js/domain` holds pure logic: no DOM access and no IndexedDB access. It works against a repo interface that wraps an in-memory cache plus an IndexedDB adapter.
- Every state change goes through `dispatch`, which checks permissions, validates, writes the change and appends an audit entry.
- Views are functions that return HTML strings, built with a tagged template that escapes interpolated values.

**Tech Stack:**
- HTML, CSS and vanilla JS (ES2022).
- IndexedDB for storage.
- `node --test` for unit tests.
- Playwright (preinstalled) driven from `node --test` for end-to-end tests.

**Spec:** `docs/superpowers/specs/2026-12-03-solar-om-v1-design.md` (§3, §4, §5, §7 and §8 as far as M1 needs them).

**Plan layout:** the code is split across part files so each file stays reviewable:
- `m1-part1-core.md`: Tasks 1–5 (scaffold, core utilities, the HTML template helper, i18n, the repo)
- `m1-part2-domain.md`: Tasks 6–10 (settings, seed, hierarchy, permissions, dispatch and actions, table state, router)
- `m1-part3-ui-base.md`: Tasks 11–13 (CSS, icons, components, overlays, shell, app boot)
- `m1-part4-views.md`: Tasks 14–16 (all views)
- `m1-part5-i18n-e2e.md`: Tasks 17–19 (dictionaries, end-to-end tests, gap docs, push)

**Conventions:**
- Each file block is introduced by a line of the form ``**File:** `path` `` followed by a fenced code block. The block holds the complete contents of that file.
- Within each task, write the test files first, run them and confirm they fail, then write the implementation and run them again until they pass.
- Commit at the end of each task.

## File map

| Path | Responsibility |
|---|---|
| `index.html` | Document shell. Loads CSS and `js/main.js`. |
| `package.json` | `type: module`, npm scripts |
| `tools/serve.mjs` | Static file server (dev and e2e) |
| `tools/seed.mjs` | CLI that writes `data/seed.json` and prints record counts and a hash |
| `js/core/{prng,ids,dates,events}.js` | Deterministic RNG, ULIDs, simulated clock, event bus |
| `js/ui/html.js` | `html` tagged template, `raw`, `esc` |
| `js/i18n/{index,en,mk}.js` | Translator, plural rules, Intl formatting, dictionaries |
| `js/store/{collections,repo,db}.js` | Collection names, in-memory repo, IndexedDB adapter |
| `js/domain/settings.js` | Default org settings and statuses |
| `js/seed/generate.js` | Deterministic fleet generator |
| `js/domain/hierarchy.js` | Tree index, subtree, ancestors, current equipment, counts, kWp |
| `js/domain/permissions.js` | `can(user, cap, settings)` |
| `js/domain/dispatch.js` | Action dispatcher + audit |
| `js/domain/actions/{index,equipment,position}.js` | M1 actions |
| `js/ui/components/tableState.js` | Pure search, sort and pagination over rows |
| `js/ui/router.js` | Hash route compile and match |
| `css/{tokens,base,layout,components,views}.css` | Design system |
| `js/ui/icons.js` | Lucide icon subset as inline SVG |
| `js/ui/components/{badge,cards,charts,statusPanel,table,tabs}.js` | UI components |
| `js/ui/overlay.js` | Toasts, form dialog, confirm dialog |
| `js/ui/prefs.js` | Per-viewer preferences in localStorage (try/catch) |
| `js/ui/routes.js` | Route table, sidebar navigation, bottom navigation |
| `js/ui/shell.js` | Layout, event delegation, rendering, global actions |
| `js/app.js`, `js/main.js` | Boot sequence |
| `js/ui/views/*.js` | Pages: dashboard, sites, site, block, equipment, position, unit, activity, search, notfound, common |
| `tests/domain/*.test.js` | Unit tests |
| `tests/e2e/smoke.test.js` | Browser smoke tests |
| `docs/gaps.md` | Missing real-world artefacts and the assumptions made in their place |

## Exit criteria (from spec §11, M1)
- `npm test` passes, covering invariants, permissions, dispatch, hierarchy, seed determinism, i18n key parity, table state and router.
- `npm run test:e2e` passes: the dashboard shows derived counts; drilling down to an inverter and changing its status creates an audit entry; the change survives a reload; language and theme switching work; at 390px width the bottom nav and drawer work; reset restores the seed data.
- The browser console shows no errors.

## Deviations found during execution (2026-12-03)
- Block profile: the inverter list moved from a separate tab onto the overview. The spec requires "connected inverters" on the block profile, and the e2e drill-down exposed that they were hidden behind a tab.
- Mobile drawer: the closed drawer now also gets `visibility: hidden`. Before, it was off-screen but still keyboard-focusable (found by the e2e test).
- CSS: the desktop hamburger button showed because `.btn` overrode `display:none` in the cascade; the selector is now more specific. KPI values no longer wrap. The topbar spacer is hidden on mobile so the search field gets the width.
- Dashboard attention list: sorted by severity (not working → out of service → in maintenance), then by code.
