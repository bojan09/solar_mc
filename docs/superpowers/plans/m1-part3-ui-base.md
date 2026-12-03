# M1 Part 3 — UI Base (Tasks 11–13)

### Task 11: Design system CSS

**File:** `css/tokens.css`

```css
:root {
  --font-sans: "Fira Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --font-mono: "Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --fs-xs: .8rem; --fs-sm: .867rem; --fs-md: .933rem; --fs-lg: 1.067rem; --fs-xl: 1.333rem; --fs-2xl: 1.6rem; --fs-3xl: 1.867rem;
  --sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px; --sp-5: 20px; --sp-6: 24px; --sp-8: 32px;
  --r-sm: 6px; --r-md: 10px; --r-full: 999px;
  --dur: 180ms; --ease: cubic-bezier(.2, .8, .2, 1);
  --sidebar-w: 248px; --topbar-h: 60px; --bottomnav-h: 64px;
  --z-sticky: 10; --z-nav: 20; --z-overlay: 40; --z-toast: 100;
  --base-fs: 15px;

  --bg: #F8FAFC; --surface: #FFFFFF; --surface-2: #F1F5F9; --border: #E2E8F0; --border-strong: #CBD5E1;
  --text: #0F172A; --text-2: #475569; --text-3: #64748B;
  --primary: #0369A1; --primary-hover: #075985; --primary-fg: #FFFFFF; --primary-soft: #E0F2FE;
  --nav-bg: #0F172A; --nav-text: #CBD5E1; --nav-text-active: #FFFFFF; --nav-item-active: #1E293B; --nav-muted: #94A3B8;
  --brand: #F59E0B;
  --ok: #15803D; --ok-soft: #DCFCE7; --warn: #B45309; --warn-soft: #FEF3C7;
  --danger: #B91C1C; --danger-soft: #FEE2E2; --info: #1D4ED8; --info-soft: #DBEAFE;
  --neutral: #64748B; --neutral-soft: #F1F5F9;
  --shadow-1: 0 1px 2px rgba(15, 23, 42, .06), 0 1px 3px rgba(15, 23, 42, .08);
  --shadow-modal: 0 20px 50px rgba(15, 23, 42, .25);
  --focus: 0 0 0 3px rgba(3, 105, 161, .4);
}
:root[data-theme="dark"] {
  --bg: #0B1120; --surface: #111827; --surface-2: #1F2937; --border: #334155; --border-strong: #475569;
  --text: #E2E8F0; --text-2: #94A3B8; --text-3: #94A3B8;
  --primary: #38BDF8; --primary-hover: #7DD3FC; --primary-fg: #0B1120; --primary-soft: #0C2A3E;
  --nav-bg: #060B16; --nav-item-active: #1E293B;
  --ok: #4ADE80; --ok-soft: #052E16; --warn: #FBBF24; --warn-soft: #3B2A05;
  --danger: #F87171; --danger-soft: #3B0D0D; --info: #93C5FD; --info-soft: #172554;
  --neutral: #94A3B8; --neutral-soft: #1F2937;
  --shadow-1: 0 1px 2px rgba(0, 0, 0, .4); --shadow-modal: 0 20px 50px rgba(0, 0, 0, .6);
  --focus: 0 0 0 3px rgba(56, 189, 248, .5);
}
:root[data-theme="sunlight"] {
  --base-fs: 17px;
  --bg: #FFFFFF; --surface: #FFFFFF; --surface-2: #F3F4F6; --border: #1F2937; --border-strong: #000000;
  --text: #000000; --text-2: #111827; --text-3: #1F2937;
  --primary: #003F6B; --primary-hover: #002A48; --primary-soft: #D6EBFA;
  --nav-bg: #000000; --nav-text: #FFFFFF; --nav-item-active: #1F2937; --nav-muted: #E5E7EB;
  --ok: #065F2C; --warn: #7A3A00; --danger: #8B0000; --info: #0B3B9C; --neutral: #1F2937;
  --focus: 0 0 0 3px #000;
}
```

**File:** `css/base.css`

```css
*, *::before, *::after { box-sizing: border-box; }
html { font-size: var(--base-fs); -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--bg); color: var(--text); font-family: var(--font-sans); font-size: 1rem; line-height: 1.5; -webkit-font-smoothing: antialiased; }
h1, h2, h3 { margin: 0; line-height: 1.25; font-weight: 600; }
h1 { font-size: var(--fs-2xl); }
h2 { font-size: var(--fs-lg); }
a { color: var(--primary); text-decoration: none; }
a:hover { text-decoration: underline; }
button, input, select, textarea { font: inherit; color: inherit; }
button { cursor: pointer; touch-action: manipulation; }
:focus-visible { outline: none; box-shadow: var(--focus); border-radius: var(--r-sm); }
.mono { font-family: var(--font-mono); font-variant-numeric: tabular-nums; font-size: .95em; }
.muted { color: var(--text-2); }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.skip-link { position: absolute; left: -9999px; top: 8px; z-index: var(--z-toast); background: var(--surface); color: var(--text); padding: 8px 12px; border: 1px solid var(--border); border-radius: var(--r-sm); }
.skip-link:focus { left: 8px; }
.boot { display: grid; place-items: center; min-height: 100dvh; color: var(--text-2); }
svg.i { flex: none; }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0s !important; transition-duration: 0s !important; } }
```

**File:** `css/layout.css`

```css
.app { display: grid; grid-template-columns: var(--sidebar-w) minmax(0, 1fr); min-height: 100dvh; }
.sidebar { background: var(--nav-bg); color: var(--nav-text); position: sticky; top: 0; height: 100dvh; overflow-y: auto; display: flex; flex-direction: column; padding: var(--sp-4) var(--sp-3); }
.brand { display: flex; align-items: center; gap: var(--sp-2); padding: var(--sp-2) var(--sp-3) var(--sp-5); color: #fff; font-weight: 700; font-size: var(--fs-xl); }
.brand .logo { color: var(--brand); }
.nav-group { margin-bottom: var(--sp-4); }
.nav-group-label { font-size: var(--fs-xs); text-transform: uppercase; letter-spacing: .06em; color: var(--nav-muted); padding: 0 var(--sp-3) var(--sp-1); }
.nav-item { display: flex; align-items: center; gap: var(--sp-3); padding: 10px var(--sp-3); border-radius: var(--r-sm); color: var(--nav-text); font-size: var(--fs-md); min-height: 44px; transition: background var(--dur) var(--ease); }
.nav-item:hover { background: var(--nav-item-active); color: var(--nav-text-active); text-decoration: none; }
.nav-item[aria-current="page"] { background: var(--nav-item-active); color: var(--nav-text-active); box-shadow: inset 3px 0 0 var(--brand); }
.sidebar-foot { margin-top: auto; font-size: var(--fs-xs); color: var(--nav-muted); padding: var(--sp-3); }
.main-col { min-width: 0; display: flex; flex-direction: column; }
.topbar { position: sticky; top: 0; z-index: var(--z-sticky); height: var(--topbar-h); display: flex; align-items: center; gap: var(--sp-3); padding: 0 var(--sp-6); background: var(--bg); border-bottom: 1px solid var(--border); }
.topbar .search { flex: 1; max-width: 520px; position: relative; }
.topbar .search input { width: 100%; height: 40px; padding: 0 var(--sp-3) 0 38px; border: 1px solid var(--border); border-radius: var(--r-full); background: var(--surface); }
.topbar .search svg { position: absolute; left: 13px; top: 12px; color: var(--text-3); pointer-events: none; }
.topbar .spacer { flex: 1; }
.main { padding: var(--sp-6); max-width: 1440px; width: 100%; margin: 0 auto; outline: none; }
.bottomnav, .menu-btn, .scrim { display: none; }
@media (max-width: 1023px) {
  .app { grid-template-columns: minmax(0, 1fr); }
  .sidebar { position: fixed; left: 0; top: 0; z-index: var(--z-overlay); width: var(--sidebar-w); transform: translateX(-100%); transition: transform var(--dur) var(--ease); }
  .app[data-nav-open="true"] .sidebar { transform: none; }
  .app[data-nav-open="true"] .scrim { display: block; position: fixed; inset: 0; background: rgba(2, 6, 23, .5); z-index: calc(var(--z-overlay) - 1); }
  .menu-btn { display: inline-flex; }
  .topbar { padding: 0 var(--sp-4); }
  .main { padding: var(--sp-4); }
}
@media (max-width: 767px) {
  .hide-sm { display: none !important; }
  .main { padding: var(--sp-3) var(--sp-3) calc(var(--bottomnav-h) + var(--sp-6)); }
  .bottomnav { display: grid; grid-template-columns: repeat(5, 1fr); position: fixed; bottom: 0; left: 0; right: 0; height: calc(var(--bottomnav-h) + env(safe-area-inset-bottom)); padding-bottom: env(safe-area-inset-bottom); background: var(--surface); border-top: 1px solid var(--border); z-index: var(--z-nav); }
  .bottomnav a, .bottomnav button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; font-size: 11px; color: var(--text-2); background: none; border: 0; min-height: 48px; }
  .bottomnav a:hover { text-decoration: none; }
  .bottomnav [aria-current="page"] { color: var(--primary); font-weight: 600; }
  input, select, textarea { font-size: 16px !important; }
}
```

**File:** `css/components.css`

```css
.btn { display: inline-flex; align-items: center; justify-content: center; gap: var(--sp-2); height: 38px; padding: 0 var(--sp-4); border-radius: var(--r-sm); border: 1px solid var(--border-strong); background: var(--surface); color: var(--text); font-weight: 500; font-size: var(--fs-md); white-space: nowrap; transition: background var(--dur) var(--ease), border-color var(--dur) var(--ease); }
.btn:hover { background: var(--surface-2); text-decoration: none; }
.btn-primary { background: var(--primary); border-color: var(--primary); color: var(--primary-fg); }
.btn-primary:hover { background: var(--primary-hover); }
.btn-danger { background: var(--danger); border-color: var(--danger); color: #fff; }
.btn-danger:hover { background: var(--danger); filter: brightness(.92); }
.btn-ghost { background: transparent; border-color: transparent; }
.btn-icon { width: 40px; padding: 0; }
.btn-sm { height: 32px; padding: 0 var(--sp-3); font-size: var(--fs-sm); }
.btn:disabled { opacity: .45; cursor: not-allowed; }
@media (pointer: coarse) { .btn { min-height: 44px; } .btn-icon { width: 44px; } }

.card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-md); box-shadow: var(--shadow-1); padding: var(--sp-5); min-width: 0; }
.card-head { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3); margin-bottom: var(--sp-4); }
.card-head h2 { display: flex; align-items: center; gap: var(--sp-2); }
.card.flush { padding: 0; overflow: hidden; }
.card.flush > .card-head { padding: var(--sp-4) var(--sp-5) 0; }

.kpi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: var(--sp-3); margin-bottom: var(--sp-4); }
.kpi { display: flex; flex-direction: column; gap: var(--sp-1); padding: var(--sp-4); background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-md); color: var(--text); transition: border-color var(--dur) var(--ease); }
a.kpi:hover { border-color: var(--primary); text-decoration: none; }
.kpi-label { display: flex; align-items: center; gap: var(--sp-2); font-size: var(--fs-sm); color: var(--text-2); }
.kpi-value { font-family: var(--font-mono); font-variant-numeric: tabular-nums; font-size: var(--fs-3xl); font-weight: 600; line-height: 1.1; }
.kpi-sub { font-size: var(--fs-xs); color: var(--text-3); }
.kpi.tone-ok .kpi-value { color: var(--ok); }
.kpi.tone-warn .kpi-value { color: var(--warn); }
.kpi.tone-danger .kpi-value { color: var(--danger); }

.badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: var(--r-full); font-size: var(--fs-xs); font-weight: 600; white-space: nowrap; border: 1px solid transparent; }
.badge-ok { background: var(--ok-soft); color: var(--ok); }
.badge-warn { background: var(--warn-soft); color: var(--warn); }
.badge-danger { background: var(--danger-soft); color: var(--danger); }
.badge-info { background: var(--info-soft); color: var(--info); }
.badge-neutral { background: var(--neutral-soft); color: var(--neutral); border-color: var(--border); }
:root[data-theme="sunlight"] .badge { background: #fff; border-color: currentColor; }
.chip { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: var(--r-full); border: 1px dashed var(--border-strong); font-size: var(--fs-xs); color: var(--text-2); white-space: nowrap; }

.toolbar { display: flex; flex-wrap: wrap; gap: var(--sp-2); align-items: center; padding: var(--sp-3) var(--sp-4); border-bottom: 1px solid var(--border); }
.toolbar .grow { flex: 1 1 220px; }
.input, .select { height: 38px; padding: 0 var(--sp-3); border: 1px solid var(--border-strong); border-radius: var(--r-sm); background: var(--surface); min-width: 0; max-width: 100%; }
textarea.input { height: auto; min-height: 96px; padding: var(--sp-2) var(--sp-3); resize: vertical; width: 100%; }
.input[aria-invalid="true"], .select[aria-invalid="true"] { border-color: var(--danger); }

.table-wrap { overflow-x: auto; }
table.dt { width: 100%; border-collapse: collapse; font-size: var(--fs-md); }
.dt th, .dt td { padding: 10px var(--sp-3); border-bottom: 1px solid var(--border); text-align: left; vertical-align: middle; }
.dt th { font-size: var(--fs-xs); text-transform: uppercase; letter-spacing: .04em; color: var(--text-2); font-weight: 600; background: var(--surface-2); white-space: nowrap; }
.dt th button { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
.dt th button:focus-visible { box-shadow: var(--focus); }
.dt tbody tr:hover { background: var(--surface-2); }
.dt .num { text-align: right; font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
.dt th.num { font-family: var(--font-sans); }
.dt td.empty { text-align: center; color: var(--text-2); padding: var(--sp-8); }
.pager { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3); padding: var(--sp-3) var(--sp-4); font-size: var(--fs-sm); color: var(--text-2); }
.pager .btns { display: flex; align-items: center; gap: var(--sp-2); }

.tabs { display: flex; gap: var(--sp-1); border-bottom: 1px solid var(--border); margin-bottom: var(--sp-5); overflow-x: auto; }
.tabs a { padding: 10px var(--sp-4); color: var(--text-2); border-bottom: 2px solid transparent; white-space: nowrap; font-weight: 500; }
.tabs a:hover { color: var(--text); text-decoration: none; }
.tabs a[aria-current="page"] { color: var(--primary); border-bottom-color: var(--primary); }

.page-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: var(--sp-3); margin-bottom: var(--sp-5); }
.page-head .sub { color: var(--text-2); font-size: var(--fs-md); margin-top: 6px; display: flex; gap: var(--sp-2); align-items: center; flex-wrap: wrap; }
.page-actions { display: flex; gap: var(--sp-2); flex-wrap: wrap; }
.crumbs { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; font-size: var(--fs-sm); color: var(--text-2); margin-bottom: var(--sp-2); }
.crumbs a { color: var(--text-2); }
.dl { display: grid; grid-template-columns: minmax(120px, max-content) 1fr; gap: var(--sp-2) var(--sp-5); margin: 0; }
.dl dt { color: var(--text-2); font-size: var(--fs-sm); }
.dl dd { margin: 0; overflow-wrap: anywhere; }
.grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-4); margin-bottom: var(--sp-4); }
.grid-3 { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: var(--sp-4); margin-bottom: var(--sp-4); }
@media (max-width: 1023px) { .grid-2, .grid-3 { grid-template-columns: minmax(0, 1fr); } }

.legend { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-2); min-width: 180px; }
.legend li { display: flex; align-items: center; gap: var(--sp-2); font-size: var(--fs-md); }
.legend .sw { width: 10px; height: 10px; border-radius: 2px; flex: none; }
.legend .v { margin-left: auto; font-family: var(--font-mono); }
.donut-wrap { display: flex; align-items: center; gap: var(--sp-6); flex-wrap: wrap; }
.donut-num { font-family: var(--font-mono); font-size: 28px; font-weight: 600; fill: var(--text); }
.donut-sub { font-size: 12px; fill: var(--text-2); }
.statusbar { display: flex; height: 8px; border-radius: var(--r-full); overflow: hidden; background: var(--surface-2); min-width: 120px; }
.statusbar span { display: block; height: 100%; }

.timeline { list-style: none; margin: 0; padding: 0; }
.timeline li { display: grid; grid-template-columns: 12px 1fr; gap: var(--sp-3); padding-bottom: var(--sp-4); position: relative; }
.timeline li::before { content: ""; width: 10px; height: 10px; border-radius: 50%; background: var(--primary); margin-top: 7px; }
.timeline li:not(:last-child)::after { content: ""; position: absolute; left: 4px; top: 20px; bottom: 0; width: 2px; background: var(--border); }
.timeline .when { font-size: var(--fs-xs); color: var(--text-3); }
.empty-state { padding: var(--sp-6); text-align: center; color: var(--text-2); }

.dialog { border: 0; border-radius: var(--r-md); padding: 0; width: min(520px, calc(100vw - 32px)); background: var(--surface); color: var(--text); box-shadow: var(--shadow-modal); }
.dialog::backdrop { background: rgba(2, 6, 23, .55); }
.dialog header { padding: var(--sp-5) var(--sp-5) 0; }
.dialog .body { padding: var(--sp-4) var(--sp-5); display: grid; gap: var(--sp-4); }
.dialog footer { display: flex; justify-content: flex-end; gap: var(--sp-2); padding: var(--sp-4) var(--sp-5); border-top: 1px solid var(--border); }
.field { display: grid; gap: 6px; }
.field label { font-size: var(--fs-sm); font-weight: 500; }
.field .req { color: var(--danger); margin-left: 2px; }
.field .err { color: var(--danger); font-size: var(--fs-xs); }
.field .err:empty { display: none; }
.field .input, .field .select { width: 100%; }

.toasts { position: fixed; right: 16px; bottom: 16px; z-index: var(--z-toast); display: grid; gap: 8px; }
@media (max-width: 767px) { .toasts { left: 12px; right: 12px; bottom: calc(var(--bottomnav-h) + 12px); } }
.toast { padding: 12px 14px; border-radius: var(--r-sm); background: var(--text); color: var(--bg); box-shadow: var(--shadow-modal); font-size: var(--fs-md); max-width: 420px; animation: toast-in 200ms var(--ease); }
.toast.err { background: var(--danger); color: #fff; }
@keyframes toast-in { from { transform: translateY(8px); opacity: 0; } to { transform: none; opacity: 1; } }

.menu { position: relative; }
.menu-pop { position: absolute; right: 0; top: calc(100% + 6px); min-width: 250px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-md); box-shadow: var(--shadow-modal); padding: var(--sp-2); z-index: var(--z-overlay); }
.menu-pop[hidden] { display: none; }
.menu-pop .mi { display: flex; align-items: center; gap: var(--sp-2); width: 100%; padding: 8px 10px; border: 0; background: none; border-radius: var(--r-sm); text-align: left; min-height: 40px; }
.menu-pop .mi:hover { background: var(--surface-2); }
.menu-pop .mi[aria-checked="true"] { font-weight: 600; color: var(--primary); }
.menu-pop hr { border: 0; border-top: 1px solid var(--border); margin: 6px 0; }
.menu-pop .lbl { font-size: var(--fs-xs); color: var(--text-3); padding: 6px 10px 2px; text-transform: uppercase; letter-spacing: .05em; }
.avatar { width: 32px; height: 32px; border-radius: 50%; background: var(--primary); color: var(--primary-fg); display: grid; place-items: center; font-size: 12px; font-weight: 700; flex: none; }
.userbtn { display: flex; align-items: center; gap: var(--sp-2); background: none; border: 0; padding: 4px 6px; border-radius: var(--r-sm); min-height: 44px; }
.userbtn .who { display: flex; flex-direction: column; line-height: 1.2; text-align: left; }
.userbtn .who small { color: var(--text-2); font-size: var(--fs-xs); }
@media (max-width: 767px) { .userbtn .who { display: none; } }
```

**File:** `css/views.css`

```css
.results { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-2); }
.results li { display: flex; gap: var(--sp-3); align-items: center; flex-wrap: wrap; }
.warn-note { display: flex; gap: var(--sp-2); align-items: center; color: var(--text-2); font-size: var(--fs-sm); }
```

- [ ] Create the files. They are verified visually in Task 18.
- [ ] Commit: `feat(ui): design tokens and component styles (light/dark/sunlight)`.

### Task 12: Icons, components, overlay, prefs

**File:** `js/ui/icons.js`

```js
import { raw } from './html.js';

// Subset of Lucide icons (ISC licence), inlined so the app works offline.
const P = {
  'layout-dashboard': '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  'map-pin': '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  cpu: '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>',
  activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  contrast: '<circle cx="12" cy="12" r="10"/><path d="M12 18a6 6 0 0 0 0-12v12z"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  'chevron-left': '<path d="m15 18-6-6 6-6"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  'chevron-up': '<path d="m18 15-6-6-6 6"/>',
  'arrow-up-down': '<path d="m21 16-4 4-4-4M17 20V4M3 8l4-4 4 4M7 4v16"/>',
  'circle-check': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  'circle-x': '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>',
  'circle-pause': '<circle cx="12" cy="12" r="10"/><path d="M10 15V9M14 15V9"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  'alert-triangle': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  'more-horizontal': '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  user: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
  'rotate-ccw': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  layers: '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
};

export function icon(name, size = 18, cls = '') {
  return raw(`<svg class="i ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name] || ''}</svg>`);
}
```

**File:** `js/ui/components/badge.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';

const TONE_ICON = { ok: 'circle-check', warn: 'wrench', danger: 'circle-x', neutral: 'circle-pause', info: 'circle-check' };

export function statusInfo(app, status) {
  const st = app.settings().statuses.find((s) => s.id === status);
  return { tone: st?.tone || 'neutral', label: st?.label || app.t(`status.${status}`) };
}

// Status = icon + text + colour (never colour alone).
export function statusBadge(app, status) {
  if (!status) return html`<span class="badge badge-neutral">${app.t('common.none')}</span>`;
  const { tone, label } = statusInfo(app, status);
  return html`<span class="badge badge-${tone}">${icon(TONE_ICON[tone], 12)}${label}</span>`;
}

export const pill = (text, tone = 'neutral') => html`<span class="badge badge-${tone}">${text}</span>`;

// Counts in configured status order; 'empty' (position without a unit) last.
export function orderedCounts(app, counts) {
  const out = app.settings().statuses.map((s) => [s.id, counts[s.id] || 0]);
  if (counts.empty) out.push(['empty', counts.empty]);
  return out;
}

export function statusBar(app, entries) {
  const total = entries.reduce((a, [, v]) => a + v, 0) || 1;
  const label = entries.map(([k, v]) => `${statusInfo(app, k).label}: ${v}`).join(', ');
  return html`<div class="statusbar" role="img" aria-label="${label}" title="${label}">${entries.filter(([, v]) => v > 0).map(([k, v]) =>
    html`<span style="width:${((v / total) * 100).toFixed(2)}%;background:var(--${statusInfo(app, k).tone})"></span>`)}</div>`;
}
```

**File:** `js/ui/components/cards.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';

export function kpiTile({ label, value, icon: ic, href, tone, sub }) {
  const cls = `kpi${tone ? ` tone-${tone}` : ''}`;
  const inner = html`<span class="kpi-label">${ic ? icon(ic, 16) : ''}${label}</span><span class="kpi-value">${value}</span>${sub ? html`<span class="kpi-sub">${sub}</span>` : ''}`;
  return href ? html`<a class="${cls}" href="${href}">${inner}</a>` : html`<div class="${cls}">${inner}</div>`;
}

export function card({ title, icon: ic, actions = '', body, flush = false }) {
  return html`<section class="card${flush ? ' flush' : ''}"><div class="card-head"><h2>${ic ? icon(ic, 18) : ''}${title}</h2>${actions}</div>${body}</section>`;
}
```

**File:** `js/ui/components/charts.js`

```js
import { raw, esc } from '../html.js';

// SVG donut. segments: [{label, value, tone}] where tone maps to a CSS colour token.
export function donut(segments, { size = 160, thickness = 22, center = '', sub = '' } = {}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const c = size / 2, r = (size - thickness) / 2, C = 2 * Math.PI * r;
  let offset = 0;
  const arcs = total ? segments.filter((s) => s.value > 0).map((s) => {
    const len = (s.value / total) * C;
    const arc = `<circle r="${r}" cx="${c}" cy="${c}" fill="none" stroke="var(--${esc(s.tone)})" stroke-width="${thickness}" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${c} ${c})"><title>${esc(s.label)}: ${s.value}</title></circle>`;
    offset += len;
    return arc;
  }).join('') : '';
  const aria = esc(segments.map((s) => `${s.label} ${s.value}`).join(', '));
  return raw(`<svg class="donut" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${aria}"><circle r="${r}" cx="${c}" cy="${c}" fill="none" stroke="var(--surface-2)" stroke-width="${thickness}"/>${arcs}<text x="50%" y="50%" text-anchor="middle" class="donut-num">${esc(center)}</text><text x="50%" y="64%" text-anchor="middle" class="donut-sub">${esc(sub)}</text></svg>`);
}
```

**File:** `js/ui/components/statusPanel.js`

```js
import { html } from '../html.js';
import { donut } from './charts.js';
import { statusInfo } from './badge.js';

export function statusPanel(app, entries, sub) {
  const total = entries.reduce((a, [, v]) => a + v, 0);
  const segs = entries.map(([k, v]) => ({ ...statusInfo(app, k), value: v }));
  return html`<div class="donut-wrap">${donut(segs, { center: app.i18n.num(total), sub })}<ul class="legend">${segs.map((s) =>
    html`<li><span class="sw" style="background:var(--${s.tone})"></span>${s.label}<span class="v">${app.i18n.num(s.value)}</span></li>`)}</ul></div>`;
}
```

**File:** `js/ui/components/tabs.js`

```js
import { html, raw } from '../html.js';

export function tabsNav(items, active, base, label = 'Tabs') {
  return html`<nav class="tabs" aria-label="${label}">${items.map(([key, text]) =>
    html`<a href="${base}?tab=${key}" ${key === active ? raw('aria-current="page"') : ''}>${text}</a>`)}</nav>`;
}
```

**File:** `js/ui/components/table.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import { applyTableState } from './tableState.js';

// columns: {key, label, render?(row), text?(row), sortValue?(row), num?, sortable?, searchable?}
export function dataTable(app, { id, columns, rows, state, toolbar = '', searchable = true, empty }) {
  const { t, i18n } = app;
  const res = applyTableState(rows, columns, state);
  state.page = res.page;
  const head = columns.map((c) => {
    const cls = c.num ? 'num' : '';
    if (c.sortable === false) return html`<th class="${cls}" scope="col">${c.label}</th>`;
    const sorted = state.sort === c.key;
    const aria = sorted ? (state.dir === 'desc' ? 'descending' : 'ascending') : 'none';
    const ic = sorted ? (state.dir === 'desc' ? 'chevron-down' : 'chevron-up') : 'arrow-up-down';
    return html`<th class="${cls}" scope="col" aria-sort="${aria}"><button type="button" data-action="tsort" data-table="${id}" data-key="${c.key}">${c.label}${icon(ic, 12)}</button></th>`;
  });
  const cell = (c, r) => {
    if (c.render) return c.render(r);
    const v = c.text ? c.text(r) : r[c.key];
    return c.num && typeof v === 'number' ? i18n.num(v) : v;
  };
  const body = res.rows.length
    ? res.rows.map((r) => html`<tr>${columns.map((c) => html`<td class="${c.num ? 'num' : ''}">${cell(c, r)}</td>`)}</tr>`)
    : html`<tr><td class="empty" colspan="${columns.length}">${empty || t('common.noResults')}</td></tr>`;
  const search = searchable
    ? html`<label class="grow"><span class="sr-only">${t('common.search')}</span><input class="input" style="width:100%" type="search" id="${id}-q" data-input="tsearch" data-table="${id}" value="${state.q || ''}" placeholder="${t('common.searchTable')}"></label>`
    : '';
  return html`<div class="dt-box">
    ${search || toolbar ? html`<div class="toolbar">${search}${toolbar}</div>` : ''}
    <div class="table-wrap"><table class="dt" data-table-id="${id}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
    <div class="pager"><span data-role="range">${t('common.rowsOf', { from: i18n.num(res.from), to: i18n.num(res.to), total: i18n.num(res.total) })}</span>
      <span class="btns">
        <button class="btn btn-sm btn-icon" type="button" data-action="tpage" data-table="${id}" data-page="${res.page - 1}" ${res.page <= 1 ? 'disabled' : ''} aria-label="${t('common.prev')}">${icon('chevron-left', 14)}</button>
        <span class="mono">${res.page}/${res.pages}</span>
        <button class="btn btn-sm btn-icon" type="button" data-action="tpage" data-table="${id}" data-page="${res.page + 1}" ${res.page >= res.pages ? 'disabled' : ''} aria-label="${t('common.next')}">${icon('chevron-right', 14)}</button>
      </span></div>
  </div>`;
}
```

**File:** `js/ui/overlay.js`

```js
import { html } from './html.js';

export function toast(message, kind = 'ok') {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = `toast${kind === 'err' ? ' err' : ''}`;
  el.setAttribute('role', kind === 'err' ? 'alert' : 'status');
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.remove(), kind === 'err' ? 6000 : 3500);
}

// fields: [{name, label, type: text|textarea|select|number|date, options:[{value,label}], value, required, placeholder, help}]
// Resolves with {name: value} or null when cancelled.
export function formDialog(app, { title, body = '', fields = [], submitLabel, danger = false }) {
  const dlg = document.getElementById('dialog');
  const { t } = app;
  const ctrl = (f, id) => {
    const req = f.required ? 'required' : '';
    if (f.type === 'select') {
      return html`<select class="select" id="${id}" name="${f.name}" ${req}>${f.placeholder ? html`<option value="">${f.placeholder}</option>` : ''}${f.options.map((o) =>
        html`<option value="${o.value}" ${String(o.value) === String(f.value ?? '') ? 'selected' : ''}>${o.label}</option>`)}</select>`;
    }
    if (f.type === 'textarea') return html`<textarea class="input" id="${id}" name="${f.name}" rows="4" ${req}>${f.value ?? ''}</textarea>`;
    return html`<input class="input" id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${f.value ?? ''}" ${req}>`;
  };
  const fieldsHtml = fields.map((f) => {
    const id = `f-${f.name}`;
    return html`<div class="field"><label for="${id}">${f.label}${f.required ? html`<span class="req" aria-hidden="true">*</span>` : ''}</label>${ctrl(f, id)}${f.help ? html`<small class="muted">${f.help}</small>` : ''}<span class="err" id="${id}-err"></span></div>`;
  });
  dlg.innerHTML = String(html`<form novalidate><header><h2>${title}</h2></header><div class="body">${body}${fieldsHtml}</div><footer><button class="btn" type="button" data-dlg="cancel">${t('common.cancel')}</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="submit">${submitLabel || t('common.save')}</button></footer></form>`);
  return new Promise((resolve) => {
    const form = dlg.querySelector('form');
    const finish = (value) => { dlg.close(); resolve(value); };
    dlg.querySelector('[data-dlg="cancel"]').addEventListener('click', () => finish(null));
    dlg.oncancel = (e) => { e.preventDefault(); finish(null); };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const values = {};
      let firstBad = null;
      for (const f of fields) {
        const el = form.elements[f.name];
        const v = el.value.trim();
        values[f.name] = v;
        const bad = f.required && !v;
        dlg.querySelector(`#f-${f.name}-err`).textContent = bad ? t('err.required') : '';
        el.setAttribute('aria-invalid', bad ? 'true' : 'false');
        if (bad && !firstBad) firstBad = el;
      }
      if (firstBad) { firstBad.focus(); return; }
      finish(values);
    });
    dlg.showModal();
    (form.querySelector('input,select,textarea') || form.querySelector('[type="submit"]')).focus();
  });
}

export function confirmDialog(app, { title, body, confirmLabel, danger = false }) {
  return formDialog(app, { title, body: html`<p>${body}</p>`, submitLabel: confirmLabel, danger }).then((v) => v !== null);
}
```

**File:** `js/ui/prefs.js`

```js
// Per-viewer conveniences only (language, theme, demo user). Never business data.
const KEY = 'solar-om.prefs';

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

export const prefs = {
  get: (k) => read()[k],
  set(k, v) {
    const p = read();
    p[k] = v;
    try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage unavailable: keep in-session only */ }
  },
};
```

- [ ] Create the files. They are exercised by the e2e tests.
- [ ] Commit: `feat(ui): icons, badges, cards, donut, table, tabs, dialogs, prefs`.

### Task 13: Routes, shell and boot

**File:** `js/ui/routes.js`

```js
import * as dashboard from './views/dashboard.js';
import * as sites from './views/sites.js';
import * as site from './views/site.js';
import * as block from './views/block.js';
import * as equipment from './views/equipment.js';
import * as position from './views/position.js';
import * as unit from './views/unit.js';
import * as activity from './views/activity.js';
import * as search from './views/search.js';
import * as notfound from './views/notfound.js';

export const ROUTES = [
  { path: '/', view: dashboard, nav: 'dashboard' },
  { path: '/sites', view: sites, nav: 'sites' },
  { path: '/sites/:id', view: site, nav: 'sites' },
  { path: '/blocks/:id', view: block, nav: 'sites' },
  { path: '/equipment', view: equipment, nav: 'equipment' },
  { path: '/positions/:id', view: position, nav: 'equipment' },
  { path: '/units/:id', view: unit, nav: 'equipment' },
  { path: '/activity', view: activity, nav: 'activity' },
  { path: '/search', view: search, nav: null },
  { path: '*', view: notfound, nav: null },
];

// Only modules that exist are listed; later milestones append entries (no dead links).
export const NAV = [
  { group: 'overview', items: [{ key: 'dashboard', href: '#/', icon: 'layout-dashboard' }] },
  { group: 'assets', items: [{ key: 'sites', href: '#/sites', icon: 'map-pin' }, { key: 'equipment', href: '#/equipment', icon: 'cpu' }] },
  { group: 'insights', items: [{ key: 'activity', href: '#/activity', icon: 'activity' }] },
];

export const BOTTOM = [
  { key: 'dashboard', href: '#/', icon: 'home' },
  { key: 'sites', href: '#/sites', icon: 'map-pin' },
  { key: 'equipment', href: '#/equipment', icon: 'cpu' },
  { key: 'activity', href: '#/activity', icon: 'activity' },
  { key: 'more', action: 'openNav', icon: 'more-horizontal' },
];
```

**File:** `js/ui/shell.js`

```js
import { html } from './html.js';
import { icon } from './icons.js';
import { compile, matchRoute } from './router.js';
import { ROUTES, NAV, BOTTOM } from './routes.js';
import { toast, formDialog, confirmDialog } from './overlay.js';
import { prefs } from './prefs.js';

export function startShell(app) {
  const compiled = compile(ROUTES);
  const root = document.getElementById('app');
  let current = null;

  app.toast = toast;
  app.form = (opts) => formDialog(app, opts);
  app.confirm = (opts) => confirmDialog(app, opts);
  app.navigate = (hash) => { if (location.hash === hash) renderMain(); else location.hash = hash; };

  function applyTheme() {
    const saved = prefs.get('theme');
    const theme = saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
  }

  const closeMenus = () => {
    root.querySelectorAll('.menu-pop').forEach((p) => { p.hidden = true; });
    root.querySelectorAll('[data-action="toggleMenu"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  };
  const closeNav = () => root.querySelector('.app')?.setAttribute('data-nav-open', 'false');

  function renderShell() {
    document.documentElement.lang = app.i18n.lang;
    root.innerHTML = String(shellHtml(app));
    current = null;
    renderMain();
  }

  function renderMain() {
    const m = matchRoute(compiled, location.hash);
    const key = JSON.stringify([m.route.path, m.params, m.query]);
    const sameRoute = current?.key === key;
    current = { ...m, key, view: m.route.view };
    const main = document.getElementById('main');
    const active = document.activeElement;
    const focusId = active && active.id && main.contains(active) ? active.id : null;
    const sel = focusId && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
    let out;
    try {
      out = current.view.render(app, m.params, m.query);
    } catch (err) {
      console.error(err);
      out = html`<div class="empty-state" role="alert">${app.t('err.render')}</div>`;
    }
    main.innerHTML = String(out);
    const title = current.view.title ? current.view.title(app, m.params, m.query) : '';
    document.title = title ? `${title} · SolarOps` : 'SolarOps';
    root.querySelectorAll('[data-nav]').forEach((a) => {
      if (a.dataset.nav === m.route.nav) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    if (focusId && document.getElementById(focusId)) {
      const el = document.getElementById(focusId);
      el.focus();
      if (sel && el.setSelectionRange) { try { el.setSelectionRange(sel[0], sel[1]); } catch { /* not a text input */ } }
    } else if (!sameRoute) {
      main.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    closeNav();
  }
  app.renderMain = renderMain;
  app.renderShell = renderShell;

  const actions = {
    skip: () => document.getElementById('main').focus(),
    openNav: () => root.querySelector('.app').setAttribute('data-nav-open', 'true'),
    closeNav,
    toggleMenu(_, el) {
      const pop = document.getElementById(`menu-${el.dataset.menu}`);
      const open = pop.hidden;
      closeMenus();
      pop.hidden = !open;
      el.setAttribute('aria-expanded', String(open));
    },
    setLang(_, el) { app.i18n.setLang(el.dataset.lang); prefs.set('lang', el.dataset.lang); renderShell(); },
    setTheme(_, el) { prefs.set('theme', el.dataset.theme); applyTheme(); renderShell(); },
    setUser(_, el) {
      prefs.set('userId', el.dataset.user);
      renderShell();
      toast(app.t('user.switched', { name: app.user.name }));
    },
    async resetData() {
      closeMenus();
      const ok = await app.confirm({ title: app.t('user.reset'), body: app.t('user.resetConfirm'), confirmLabel: app.t('user.reset'), danger: true });
      if (!ok) return;
      await app.reseed();
      renderShell();
      toast(app.t('user.resetDone'));
    },
    tsort(_, el) {
      const s = app.tableState(el.dataset.table);
      if (s.sort === el.dataset.key) s.dir = s.dir === 'asc' ? 'desc' : 'asc';
      else { s.sort = el.dataset.key; s.dir = 'asc'; }
      renderMain();
    },
    tpage(_, el) { app.tableState(el.dataset.table).page = Number(el.dataset.page); renderMain(); },
  };
  const inputs = {
    tsearch(_, el) { const s = app.tableState(el.dataset.table); s.q = el.value; s.page = 1; renderMain(); },
  };
  const submits = {
    search(_, form) {
      const q = form.elements.q.value.trim();
      if (q) app.navigate(`#/search?q=${encodeURIComponent(q)}`);
    },
  };
  const find = (table, name) => current?.view.actions?.[name] || table[name];

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || !root.contains(el)) {
      if (!e.target.closest('.menu')) closeMenus();
      return;
    }
    const fn = find(actions, el.dataset.action);
    if (fn) { e.preventDefault(); fn(app, el, e); }
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (!el || !root.contains(el)) return;
    const fn = find(inputs, el.dataset.change);
    if (fn) fn(app, el, e);
  });
  let debounce;
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-input]');
    if (!el || !root.contains(el)) return;
    clearTimeout(debounce);
    debounce = setTimeout(() => { const fn = find(inputs, el.dataset.input); if (fn) fn(app, el, e); }, 200);
  });
  document.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-submit]');
    if (!form || !root.contains(form)) return;
    e.preventDefault();
    const fn = find(submits, form.dataset.submit);
    if (fn) fn(app, form, e);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenus(); closeNav(); } });
  window.addEventListener('hashchange', renderMain);
  app.bus.on('change', () => renderMain());

  applyTheme();
  renderShell();
}

function shellHtml(app) {
  const { t } = app;
  const u = app.user;
  const initials = u.name.split(' ').map((s) => s[0]).join('').slice(0, 2);
  const theme = document.documentElement.dataset.theme;
  return html`<div class="app" data-nav-open="false">
  <button class="skip-link" type="button" data-action="skip">${t('nav.skip')}</button>
  <aside class="sidebar" aria-label="${t('nav.main')}">
    <div class="brand">${icon('sun', 26, 'logo')}<span>SolarOps</span></div>
    <nav>${NAV.map((g) => html`<div class="nav-group"><div class="nav-group-label">${t(`nav.group.${g.group}`)}</div>${g.items.map((it) =>
      html`<a class="nav-item" href="${it.href}" data-nav="${it.key}">${icon(it.icon, 18)}<span>${t(`nav.${it.key}`)}</span></a>`)}</div>`)}</nav>
    <div class="sidebar-foot">SolarOps V1 · ${t('app.prototype')}</div>
  </aside>
  <div class="scrim" data-action="closeNav"></div>
  <div class="main-col">
    <header class="topbar">
      <button class="btn btn-ghost btn-icon menu-btn" type="button" data-action="openNav" aria-label="${t('nav.open')}">${icon('menu', 20)}</button>
      <form class="search" role="search" data-submit="search">
        <label class="sr-only" for="gsearch">${t('common.globalSearch')}</label>${icon('search', 16)}
        <input id="gsearch" name="q" type="search" placeholder="${t('common.globalSearch')}" autocomplete="off">
      </form>
      <span class="chip hide-sm" title="${t('app.syntheticHelp')}">${icon('database', 14)}${t('app.synthetic')}</span>
      <span class="spacer"></span>
      <div class="menu">
        <button class="btn btn-ghost btn-icon" type="button" data-action="toggleMenu" data-menu="prefs" aria-haspopup="menu" aria-expanded="false" aria-label="${t('prefs.title')}">${icon('globe', 20)}</button>
        <div class="menu-pop" id="menu-prefs" role="menu" hidden>
          <div class="lbl">${t('prefs.language')}</div>
          ${['mk', 'en'].map((l) => html`<button class="mi" type="button" role="menuitemradio" aria-checked="${app.i18n.lang === l}" data-action="setLang" data-lang="${l}">${t(`lang.${l}`)}</button>`)}
          <hr><div class="lbl">${t('prefs.theme')}</div>
          ${[['light', 'sun'], ['dark', 'moon'], ['sunlight', 'contrast']].map(([th, ic]) =>
            html`<button class="mi" type="button" role="menuitemradio" aria-checked="${theme === th}" data-action="setTheme" data-theme="${th}">${icon(ic, 16)}${t(`theme.${th}`)}</button>`)}
        </div>
      </div>
      <div class="menu">
        <button class="userbtn" type="button" data-action="toggleMenu" data-menu="user" aria-haspopup="menu" aria-expanded="false" aria-label="${u.name}">
          <span class="avatar" aria-hidden="true">${initials}</span><span class="who"><span>${u.name}</span><small>${t(`role.${u.role}`)}</small></span>${icon('chevron-down', 14)}
        </button>
        <div class="menu-pop" id="menu-user" role="menu" hidden>
          <div class="lbl">${t('user.switch')}</div>
          ${app.repo.all('users').filter((x) => x.active).map((x) =>
            html`<button class="mi" type="button" role="menuitemradio" aria-checked="${x.id === u.id}" data-action="setUser" data-user="${x.id}">${icon('user', 16)}<span>${x.name} <small class="muted">· ${t(`role.${x.role}`)}</small></span></button>`)}
          <hr><button class="mi" type="button" data-action="resetData">${icon('rotate-ccw', 16)}${t('user.reset')}</button>
        </div>
      </div>
    </header>
    <main id="main" class="main" tabindex="-1"></main>
  </div>
  <nav class="bottomnav" aria-label="${t('nav.mobile')}">${BOTTOM.map((b) => (b.action
    ? html`<button type="button" data-action="${b.action}">${icon(b.icon, 22)}<span>${t(`nav.${b.key}`)}</span></button>`
    : html`<a href="${b.href}" data-nav="${b.key}">${icon(b.icon, 22)}<span>${t(`nav.${b.key}`)}</span></a>`))}</nav>
</div>`;
}
```

**File:** `js/app.js`

```js
import { createRepo } from './store/repo.js';
import { openIdb } from './store/db.js';
import { COLLECTIONS } from './store/collections.js';
import { generateSeed, SEED_VERSION } from './seed/generate.js';
import { createDispatcher } from './domain/dispatch.js';
import { registerCoreActions } from './domain/actions/index.js';
import { can } from './domain/permissions.js';
import { DEFAULT_SETTINGS } from './domain/settings.js';
import { createClock } from './core/dates.js';
import { createBus } from './core/events.js';
import { createIdGen } from './core/ids.js';
import { createI18n } from './i18n/index.js';
import en from './i18n/en.js';
import mk from './i18n/mk.js';
import { prefs } from './ui/prefs.js';
import { startShell } from './ui/shell.js';

async function reseed(repo) {
  await repo.clear();
  const { collections } = generateSeed();
  for (const [c, rows] of Object.entries(collections)) await repo.bulkPut(c, rows);
}

export async function boot() {
  const adapter = await openIdb('solar-om', COLLECTIONS).catch((e) => { console.warn('IndexedDB unavailable, using memory only', e); return null; });
  const repo = createRepo(adapter);
  await repo.load();
  const lang = prefs.get('lang') || (navigator.language?.toLowerCase().startsWith('mk') ? 'mk' : 'en');
  const i18n = createI18n({ en, mk }, lang);
  if (repo.get('meta', 'seedVersion')?.value !== SEED_VERSION) {
    document.querySelector('.boot').textContent = i18n.t('app.loading');
    await reseed(repo);
  }
  const bus = createBus();
  const clock = createClock(() => repo.get('meta', 'simToday')?.value || null);
  const dispatcher = createDispatcher({ repo, clock, newId: createIdGen(), bus });
  registerCoreActions(dispatcher);

  const tables = new Map();
  const app = {
    repo, bus, clock, i18n, dispatcher,
    t: (k, p) => i18n.t(k, p),
    org: () => repo.all('orgs')[0],
    settings: () => repo.all('orgs')[0]?.settings || DEFAULT_SETTINGS,
    get user() {
      const u = repo.get('users', prefs.get('userId'));
      return u && u.active ? u : repo.get('users', 'usr_admin');
    },
    can(cap) { return can(this.user, cap, this.settings()); },
    run(action, payload) {
      const r = dispatcher.dispatch(action, payload, this.user);
      if (!r.ok) app.toast(app.t(`err.${r.error}`), 'err');
      return r;
    },
    tableState(id, defaults = {}) {
      if (!tables.has(id)) tables.set(id, { q: '', sort: null, dir: 'asc', page: 1, pageSize: 25, ...defaults });
      return tables.get(id);
    },
    async reseed() { await reseed(repo); tables.clear(); },
  };
  startShell(app);
  return app;
}
```

**File:** `js/main.js`

```js
import { boot } from './app.js';

boot().then((app) => { window.__app = app; }).catch((err) => {
  console.error(err);
  const el = document.getElementById('app');
  el.innerHTML = '';
  const div = document.createElement('div');
  div.className = 'boot';
  div.setAttribute('role', 'alert');
  div.textContent = `Failed to start: ${err.message}`;
  el.appendChild(div);
});
```

- [ ] Create the files. Running the app needs the views from Part 4.
- [ ] Commit: `feat(ui): shell, routing, event delegation, app boot`.
