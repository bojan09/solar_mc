# M2 Part 4 — UI infrastructure (Tasks 9–10)

### Task 9: Vendor QR, i18n merge, icons, components, app wiring

Vendor the QR library. The file keeps its MIT header.

```bash
npm pack qrcode-generator@1.4.4 --pack-destination /tmp && tar xzf /tmp/qrcode-generator-1.4.4.tgz -C /tmp && mkdir -p js/vendor && cp /tmp/package/qrcode.js js/vendor/qrcode.js
```

The vendored file is CommonJS while the project is `type: module`, so Node tests need a local override:

**File:** `js/vendor/package.json`

```json
{
  "type": "commonjs"
}
```

**File:** `index.html`

```html
<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>SolarOps</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600&family=Fira+Sans:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="css/tokens.css">
<link rel="stylesheet" href="css/base.css">
<link rel="stylesheet" href="css/layout.css">
<link rel="stylesheet" href="css/components.css">
<link rel="stylesheet" href="css/views.css">
</head>
<body>
<div id="app"><div class="boot" role="status">Loading…</div></div>
<div id="toasts" class="toasts" aria-live="polite"></div>
<dialog id="dialog" class="dialog"></dialog>
<script src="js/vendor/qrcode.js"></script>
<script type="module" src="js/main.js"></script>
</body>
</html>
```

**File:** `js/i18n/dict.js`

```js
import en from './en.js';
import mk from './mk.js';
import enM2 from './en-m2.js';
import mkM2 from './mk-m2.js';

export function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const both = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object';
    out[k] = both ? deepMerge(a[k], v) : v;
  }
  return out;
}

export const dicts = { en: deepMerge(en, enM2), mk: deepMerge(mk, mkM2) };
```

**File:** `tests/domain/i18n.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createI18n } from '../../js/i18n/index.js';
import { dicts, deepMerge } from '../../js/i18n/dict.js';

test('interpolates; falls back to en, then to the key', () => {
  const i = createI18n({ en: { a: { b: 'Hi {name}' }, only: 'E' }, mk: { a: { b: 'Здраво {name}' } } }, 'mk');
  assert.equal(i.t('a.b', { name: 'X' }), 'Здраво X');
  assert.equal(i.t('only'), 'E');
  assert.equal(i.t('missing.key'), 'missing.key');
});

test('macedonian plural rules (CLDR: one for n%10==1 except 11)', () => {
  const i = createI18n({ en: {}, mk: { c: { one: '{n} локација', other: '{n} локации' } } }, 'mk');
  assert.equal(i.t('c', { n: 1 }), '1 локација');
  assert.equal(i.t('c', { n: 21 }), '21 локација');
  assert.equal(i.t('c', { n: 11 }), '11 локации');
});

const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) =>
  v && typeof v === 'object' && !('other' in v) ? keys(v, `${p}${k}.`) : [p + k]);

test('merged mk and en dictionaries have identical key sets', () => {
  const en = keys(dicts.en).sort(), mk = keys(dicts.mk).sort();
  assert.deepEqual(mk.filter((k) => !en.includes(k)), []);
  assert.deepEqual(en.filter((k) => !mk.includes(k)), []);
});

test('deepMerge keeps base keys and adds nested ones', () => {
  assert.deepEqual(deepMerge({ a: { x: 1 }, b: 1 }, { a: { y: 2 }, c: 3 }), { a: { x: 1, y: 2 }, b: 1, c: 3 });
});

test('money formats MKD without decimals; setLang switches', () => {
  const i = createI18n(dicts, 'mk');
  assert.match(i.money(12345.5), /12\.346/);
  i.setLang('en');
  assert.equal(i.lang, 'en');
});

test('every audit, notify and error key used by domain code exists in en', async () => {
  const fs = await import('node:fs');
  const src = ['js/domain/actions/workorders.js', 'js/domain/actions/equipment.js', 'js/domain/actions/approvals.js', 'js/domain/actions/warranty.js', 'js/domain/actions/position.js']
    .map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const used = new Set([...src.matchAll(/'((?:audit|notify)\.[a-zA-Z_.]+)'/g)].map((m) => m[1]));
  for (const m of src.matchAll(/return '([a-z_]+)'/g)) used.add(`err.${m[1]}`);
  for (const m of src.matchAll(/code: '([a-z_]+)'/g)) used.add(`err.${m[1]}`);
  const i = createI18n(dicts, 'en');
  const missing = [...used].filter((k) => i.t(k) === k);
  assert.deepEqual(missing, []);
});
```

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
  'qr-code': '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3M21 21v.01M12 7v3a2 2 0 0 1-2 2H7M3 12h.01M12 3h.01M12 16v.01M16 12h1M21 12v.01M12 21v-1"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  'plus-circle': '<circle cx="12" cy="12" r="10"/><path d="M8 12h8M12 8v8"/>',
  'clipboard-check': '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  'message-square': '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  'shield-check': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  package: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12M3.29 7 12 12l8.71-5"/>',
  'user-check': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  play: '<path d="m6 3 14 9-14 9z"/>',
  pause: '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  'arrow-right-left': '<path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
  'file-text': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8"/>',
};

export function icon(name, size = 18, cls = '') {
  return raw(`<svg class="i ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name] || ''}</svg>`);
}
```

**File:** `js/ui/components/woBadges.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';

const WO_TONE = { open: 'info', assigned: 'info', in_progress: 'warn', on_hold: 'neutral', completed: 'ok', cancelled: 'neutral' };
const WO_ICON = { open: 'circle-pause', assigned: 'user-check', in_progress: 'wrench', on_hold: 'pause', completed: 'circle-check', cancelled: 'ban' };
const PRI_TONE = { low: 'neutral', medium: 'info', high: 'warn', critical: 'danger' };

export const woStatusBadge = (app, s) => html`<span class="badge badge-${WO_TONE[s]}">${icon(WO_ICON[s], 12)}${app.t(`wo.status.${s}`)}</span>`;
export const priorityBadge = (app, p) => html`<span class="badge badge-${PRI_TONE[p]}">${icon(p === 'critical' || p === 'high' ? 'alert-triangle' : 'chevron-up', 12)}${app.t(`priority.${p}`)}</span>`;
```

**File:** `js/ui/components/qr.js`

```js
import { raw, esc } from '../html.js';

// Renders with the vendored qrcode-generator (global `qrcode`), ECC level Q (25% recovery for dirty field labels).
export function qrMatrix(text) {
  const q = globalThis.qrcode(0, 'Q');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  return { n, dark: (r, c) => q.isDark(r, c) };
}

export function qrSvgString(text, { size = 200, margin = 4, label = '' } = {}) {
  const { n, dark } = qrMatrix(text);
  const total = n + margin * 2;
  const extra = label ? 5 : 0;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (dark(r, c)) d += `M${c + margin},${r + margin}h1v1h-1z`;
  const h = Math.round((size * (total + extra)) / total);
  const text_ = label ? `<text x="${total / 2}" y="${total + 2.5}" font-size="3" text-anchor="middle" font-family="monospace" fill="#000">${esc(label)}</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total + extra}" width="${size}" height="${h}" shape-rendering="crispEdges" role="img" aria-label="QR ${esc(label)}"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/>${text_}</svg>`;
}

export const qrSvg = (text, opts) => raw(qrSvgString(text, opts));

function download(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function downloadSvg(name, text, label) {
  download(`${name}.svg`, new Blob([qrSvgString(text, { size: 512, label })], { type: 'image/svg+xml' }));
}

export async function downloadPng(name, text, label) {
  const url = URL.createObjectURL(new Blob([qrSvgString(text, { size: 1024, label })], { type: 'image/svg+xml' }));
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || 1024;
  c.height = img.naturalHeight || 1024;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  download(`${name}.png`, blob);
}
```

**File:** `tests/domain/qr-svg.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
globalThis.qrcode = require('../../js/vendor/qrcode.js');
const { qrMatrix, qrSvgString } = await import('../../js/ui/components/qr.js');

test('QR for a record URL is a valid square matrix with finder patterns', () => {
  const { n, dark } = qrMatrix('https://ops.example/index.html#/q/pos_01KDZ4R2W9ABCDEFGHJKMNPQRS');
  assert.ok(n >= 21 && (n - 17) % 4 === 0, String(n));
  for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    assert.equal(dark(r, c), true);
    assert.equal(dark(r + 1, c + 1), false);
    assert.equal(dark(r + 3, c + 3), true);
  }
});

test('SVG output escapes the label and has a white background', () => {
  const svg = qrSvgString('x', { label: '<INV01>' });
  assert.match(svg, /^<svg xmlns/);
  assert.ok(svg.includes('&lt;INV01&gt;'));
  assert.ok(svg.includes('fill="#fff"'));
});
```

**File:** `js/ui/photo.js`

```js
// Downscale photos client-side before storing (keeps IndexedDB small; JPEG ~100–300 kB).
export function readImage(file, max = 1280, quality = 0.8) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) { reject(new Error('invalid_file')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve({ name: file.name, dataUrl: c.toDataURL('image/jpeg', quality) });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('invalid_file')); };
    img.src = url;
  });
}
```

**File:** `js/ui/qrActions.js`

```js
import { qrUrl } from '../domain/qr.js';
import { downloadPng, downloadSvg } from './components/qr.js';

// Global actions available on any view (registered via app.extraActions).
export const qrActions = {
  qrPng(app, el) {
    downloadPng(`qr-${el.dataset.label || el.dataset.id}`, qrUrl(location.href, el.dataset.id), el.dataset.label)
      .catch(() => app.toast(app.t('err.render'), 'err'));
  },
  qrSvg(app, el) {
    downloadSvg(`qr-${el.dataset.label || el.dataset.id}`, qrUrl(location.href, el.dataset.id), el.dataset.label);
  },
};
```

In `js/ui/shell.js`, change the action lookup so app-level extra actions are found:

```js
// before
  const find = (table, name) => current?.view.actions?.[name] || table[name];
// after
  const find = (table, name) => current?.view.actions?.[name] || table[name] || app.extraActions?.[name];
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
import { dicts } from './i18n/dict.js';
import { prefs } from './ui/prefs.js';
import { startShell } from './ui/shell.js';
import { qrActions } from './ui/qrActions.js';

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
  const i18n = createI18n(dicts, lang);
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
    repo, bus, clock, i18n, dispatcher, extraActions: qrActions,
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
      if (!r.ok) {
        const base = app.t(`err.${r.error}`);
        const details = (r.details || []).map((d) => app.t(`err.${d}`)).join(', ');
        app.toast(details ? `${base}: ${details}` : base, 'err');
      }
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
import * as workorders from './views/workorders.js';
import * as woNew from './views/woNew.js';
import * as wo from './views/wo.js';
import * as approvals from './views/approvals.js';
import * as scan from './views/scan.js';
import * as qr from './views/q.js';
import * as notfound from './views/notfound.js';

export const ROUTES = [
  { path: '/', view: dashboard, nav: 'dashboard' },
  { path: '/sites', view: sites, nav: 'sites' },
  { path: '/sites/:id', view: site, nav: 'sites' },
  { path: '/blocks/:id', view: block, nav: 'sites' },
  { path: '/equipment', view: equipment, nav: 'equipment' },
  { path: '/positions/:id', view: position, nav: 'equipment' },
  { path: '/units/:id', view: unit, nav: 'equipment' },
  { path: '/work-orders', view: workorders, nav: 'workOrders' },
  { path: '/work-orders/new', view: woNew, nav: 'report' },
  { path: '/work-orders/:id', view: wo, nav: 'workOrders' },
  { path: '/approvals', view: approvals, nav: 'approvals' },
  { path: '/scan', view: scan, nav: 'scan' },
  { path: '/q/:id', view: qr, nav: null },
  { path: '/activity', view: activity, nav: 'activity' },
  { path: '/search', view: search, nav: null },
  { path: '*', view: notfound, nav: null },
];

// Only modules that exist are listed; later milestones append entries (no dead links).
export const NAV = [
  { group: 'overview', items: [{ key: 'dashboard', href: '#/', icon: 'layout-dashboard' }] },
  { group: 'assets', items: [{ key: 'sites', href: '#/sites', icon: 'map-pin' }, { key: 'equipment', href: '#/equipment', icon: 'cpu' }, { key: 'scan', href: '#/scan', icon: 'qr-code' }] },
  { group: 'maintenance', items: [{ key: 'workOrders', href: '#/work-orders', icon: 'wrench' }, { key: 'approvals', href: '#/approvals', icon: 'user-check' }] },
  { group: 'insights', items: [{ key: 'activity', href: '#/activity', icon: 'activity' }] },
];

export const BOTTOM = [
  { key: 'dashboard', href: '#/', icon: 'home' },
  { key: 'myWork', href: '#/work-orders?filter=mine', icon: 'wrench', nav: 'workOrders' },
  { key: 'scan', href: '#/scan', icon: 'qr-code' },
  { key: 'report', href: '#/work-orders/new', icon: 'plus-circle' },
  { key: 'more', action: 'openNav', icon: 'more-horizontal' },
];
```

In `js/ui/shell.js`, highlight bottom-nav items that map to a different nav key (My work → `workOrders`):

```js
// before
    : html`<a href="${b.href}" data-nav="${b.key}">${icon(b.icon, 22)}<span>${t(`nav.${b.key}`)}</span></a>`))}</nav>
// after
    : html`<a href="${b.href}" data-nav="${b.nav || b.key}">${icon(b.icon, 22)}<span>${t(`nav.${b.key}`)}</span></a>`))}</nav>
```

**File:** `css/views.css`

```css
.results { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-2); }
.results li { display: flex; gap: var(--sp-3); align-items: center; flex-wrap: wrap; }
.warn-note { display: flex; gap: var(--sp-2); align-items: center; color: var(--text-2); font-size: var(--fs-sm); }
.section-title { margin: var(--sp-5) 0 var(--sp-3); }
.small { font-size: var(--fs-sm); }
.stack { display: grid; gap: var(--sp-4); }
.btn-row { display: flex; flex-wrap: wrap; gap: var(--sp-2); margin-top: var(--sp-3); }
.chips { display: flex; flex-wrap: wrap; gap: var(--sp-2); margin-bottom: var(--sp-4); }
.chips button { height: 36px; padding: 0 var(--sp-3); border-radius: var(--r-full); border: 1px solid var(--border-strong); background: var(--surface); font-size: var(--fs-sm); display: inline-flex; align-items: center; gap: 6px; }
.chips button[aria-pressed="true"] { background: var(--primary); border-color: var(--primary); color: var(--primary-fg); }
.chips .n { font-family: var(--font-mono); opacity: .85; }
.stepper { display: flex; list-style: none; margin: 0 0 var(--sp-4); padding: 0; gap: var(--sp-1); flex-wrap: wrap; }
.stepper li { flex: 1 1 110px; padding: 8px 12px; border-radius: var(--r-sm); background: var(--surface-2); color: var(--text-2); font-size: var(--fs-sm); font-weight: 500; border-top: 3px solid var(--border); }
.stepper li.done { border-top-color: var(--ok); color: var(--text); }
.stepper li.current { border-top-color: var(--primary); color: var(--primary); background: var(--primary-soft); }
.checklist { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-1); }
.checklist label, .check { display: flex; gap: var(--sp-3); align-items: center; min-height: 40px; cursor: pointer; }
.checklist input, .check input { width: 20px; height: 20px; accent-color: var(--primary); flex: none; }
.thumbs { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: var(--sp-2); }
.thumbs img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: var(--r-sm); border: 1px solid var(--border); display: block; }
.thumb { position: relative; }
.thumb button { position: absolute; top: 4px; right: 4px; }
.comments { list-style: none; margin: var(--sp-4) 0 0; padding: 0; display: grid; gap: var(--sp-3); }
.comments li { padding: var(--sp-3); background: var(--surface-2); border-radius: var(--r-sm); }
.comments .who { font-weight: 600; font-size: var(--fs-sm); }
.comments .when { font-weight: 400; color: var(--text-3); margin-left: 6px; }
.comment-form { display: grid; gap: var(--sp-2); }
.qr-panel { display: flex; gap: var(--sp-6); flex-wrap: wrap; align-items: flex-start; }
.qr-img { background: #fff; padding: var(--sp-2); border: 1px solid var(--border); border-radius: var(--r-sm); line-height: 0; }
.qr-panel .dl dd { overflow-wrap: anywhere; }
.form-page { max-width: 760px; }
.form-page fieldset { border: 1px solid var(--border); border-radius: var(--r-sm); padding: var(--sp-4); margin: 0; display: grid; gap: var(--sp-3); }
.form-page legend { font-weight: 600; padding: 0 6px; }
.grid-3c { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--sp-3); }
@media (max-width: 767px) { .grid-3c { grid-template-columns: minmax(0, 1fr); } }
.approval-list { display: grid; gap: var(--sp-4); }
.file-btn { cursor: pointer; margin-top: var(--sp-3); }
.timeline.compact li { padding-bottom: var(--sp-2); }
.dt tfoot th { background: transparent; font-size: var(--fs-sm); text-transform: none; letter-spacing: 0; }
video.scan { width: 100%; max-width: 420px; border-radius: var(--r-md); background: #000; aspect-ratio: 4 / 3; object-fit: cover; }
.demo-list { display: flex; flex-wrap: wrap; gap: var(--sp-2); }
```

- [ ] Write `qr-svg.test.js` and the new `i18n.test.js` (both FAIL) → implement Task 9 and the dictionaries (Task 10) → `npm test` PASS.
- [ ] Commit: `feat(ui): QR rendering, merged dictionaries, icons, app wiring for M2`.

### Task 10: Dictionaries for M2

The dictionaries live in `m2-part4b-dicts.md`, so this file stays reviewable.
