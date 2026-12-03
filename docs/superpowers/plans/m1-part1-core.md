# M1 Part 1 — Core (Tasks 1–5)

### Task 1: Scaffold

**File:** `package.json`

```json
{
  "name": "solar-om-prototype",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test \"tests/domain/*.test.js\"",
    "test:e2e": "node --test --test-concurrency=1 \"tests/e2e/*.test.js\"",
    "serve": "node tools/serve.mjs",
    "seed": "node tools/seed.mjs"
  }
}
```

**File:** `.gitignore`

```text
node_modules/
data/seed.json
test-results/
*.log
```

**File:** `tools/serve.mjs`

```js
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

export function startServer({ root = process.cwd(), port = 5173 } = {}) {
  const base = path.resolve(root);
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    const file = path.join(base, urlPath === '/' ? 'index.html' : urlPath);
    if (!file.startsWith(base)) { res.writeHead(403); res.end(); return; }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(buf);
    });
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const port = Number(process.env.PORT || 5173);
  startServer({ port }).then(() => console.log(`SolarOps prototype: http://localhost:${port}/`));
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
<script type="module" src="js/main.js"></script>
</body>
</html>
```

- [ ] Create the files, run `node tools/serve.mjs` and confirm it serves `/` (the page shows "Loading…" until Task 13).
- [ ] Commit: `chore: scaffold prototype project`.

### Task 2: Core utilities

**File:** `tests/domain/core.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../../js/core/prng.js';
import { ulid, createIdGen } from '../../js/core/ids.js';
import { createClock, addDays, isoDate, daysBetween } from '../../js/core/dates.js';
import { createBus } from '../../js/core/events.js';

test('rng is deterministic and in [0,1)', () => {
  const a = makeRng(42), b = makeRng(42);
  const xs = Array.from({ length: 5 }, () => a.next());
  const ys = Array.from({ length: 5 }, () => b.next());
  assert.deepEqual(xs, ys);
  assert.ok(xs.every((x) => x >= 0 && x < 1));
});

test('rng.int is inclusive and bounded', () => {
  const r = makeRng(1);
  const seen = new Set();
  for (let i = 0; i < 1000; i++) { const v = r.int(3, 5); assert.ok(v >= 3 && v <= 5); seen.add(v); }
  assert.equal(seen.size, 3);
});

test('ulid is 26 Crockford chars and time-sortable', () => {
  const a = ulid(1000, () => 0.5), b = ulid(2000, () => 0.5);
  assert.match(a, /^[0-9A-HJKMNP-TV-Z]{26}$/);
  assert.ok(a < b);
});

test('id generator prefixes ids', () => {
  const gen = createIdGen();
  assert.match(gen('aud'), /^aud_[0-9A-Z]{26}$/);
});

test('clock uses simulated date when set', () => {
  let sim = '2027-01-15';
  const c = createClock(() => sim);
  assert.equal(isoDate(c.today()), '2027-01-15');
  assert.ok(c.nowIso().startsWith('2027-01-15T'));
  sim = null;
  assert.equal(isoDate(c.today()), isoDate(Date.now()));
});

test('date helpers', () => {
  assert.equal(isoDate(addDays('2026-12-30', 3)), '2027-01-02');
  assert.equal(daysBetween('2026-12-01', '2026-12-31'), 30);
});

test('bus on/emit/off', () => {
  const b = createBus();
  let n = 0;
  const off = b.on('x', (v) => { n += v; });
  b.emit('x', 2); off(); b.emit('x', 5);
  assert.equal(n, 2);
});
```

**File:** `js/core/prng.js`

```js
// Deterministic PRNG (mulberry32). Used by the seed generator so demo data is reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    float: (min, max) => min + next() * (max - min),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
  };
}
```

**File:** `js/core/ids.js`

```js
// ULID-style ids: 10 chars of time + 16 chars of randomness, Crockford base32.
// Ids are immutable and are what QR codes encode; never derive them from names or serials.
const ENC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function ulid(time = Date.now(), rand = Math.random) {
  let t = Math.floor(time);
  let ts = '';
  for (let i = 0; i < 10; i++) { ts = ENC[t % 32] + ts; t = Math.floor(t / 32); }
  let r = '';
  for (let i = 0; i < 16; i++) r += ENC[Math.floor(rand() * 32)];
  return ts + r;
}

export function createIdGen(rand = Math.random, now = () => Date.now()) {
  return (prefix) => `${prefix}_${ulid(now(), rand)}`;
}
```

**File:** `js/core/dates.js`

```js
export const DAY = 86400000;

export const isoDate = (d) => new Date(d).toISOString().slice(0, 10);
export const addDays = (d, n) => new Date(new Date(d).getTime() + n * DAY);
export const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / DAY);
export const monthKey = (d) => new Date(d).toISOString().slice(0, 7);

// getSimDate returns 'YYYY-MM-DD' or null. A simulated date lets the demo advance time (PM due dates).
export function createClock(getSimDate = () => null) {
  return {
    today() {
      const sim = getSimDate();
      return new Date(`${sim || isoDate(Date.now())}T00:00:00Z`);
    },
    todayIso() { return isoDate(this.today()); },
    nowIso() {
      const sim = getSimDate();
      const real = new Date().toISOString();
      return sim ? sim + real.slice(10) : real;
    },
  };
}
```

**File:** `js/core/events.js`

```js
export function createBus() {
  const handlers = new Map();
  return {
    on(event, fn) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event).add(fn);
      return () => handlers.get(event).delete(fn);
    },
    emit(event, data) {
      for (const fn of handlers.get(event) || []) fn(data);
    },
  };
}
```

- [ ] Write the test, run `node --test tests/domain/core.test.js` and expect a FAIL (modules missing).
- [ ] Write the modules and rerun: PASS.
- [ ] Commit: `feat(core): prng, ids, clock, event bus`.

### Task 3: HTML template helper

**File:** `tests/domain/html.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, raw, esc } from '../../js/ui/html.js';

test('escapes interpolations in text and attributes', () => {
  const s = String(html`<p title="${'"x"'}">${'<b>&'}</p>`);
  assert.equal(s, '<p title="&quot;x&quot;">&lt;b&gt;&amp;</p>');
});

test('nested html and raw are not re-escaped; arrays join; null/false render empty', () => {
  const inner = html`<i>${'a'}</i>`;
  assert.equal(String(html`${inner}${raw('<br>')}${[1, 2]}${null}${false}${0}`), '<i>a</i><br>120');
});

test('esc handles quotes', () => {
  assert.equal(esc(`'"`), '&#39;&quot;');
});
```

**File:** `js/ui/html.js`

```js
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export class Raw {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}

export const raw = (s) => new Raw(String(s));
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => MAP[c]);

function flat(v) {
  if (v === null || v === undefined || v === false) return '';
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(flat).join('');
  return esc(v);
}

// Tagged template: every interpolation is escaped unless it is Raw (or produced by html``).
export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += flat(values[i]) + strings[i + 1];
  return new Raw(out);
}
```

- [ ] Test (FAIL) → implement → test (PASS).
- [ ] Commit: `feat(ui): escaping html template helper`.

### Task 4: i18n runtime

**File:** `tests/domain/i18n.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createI18n } from '../../js/i18n/index.js';
import en from '../../js/i18n/en.js';
import mk from '../../js/i18n/mk.js';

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

test('mk and en dictionaries have identical key sets', () => {
  const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' && !('other' in v) ? keys(v, `${p}${k}.`) : [p + k]);
  assert.deepEqual(keys(mk).sort(), keys(en).sort());
});

test('money formats MKD without decimals; setLang switches', () => {
  const i = createI18n({ en, mk }, 'mk');
  assert.match(i.money(12345.5), /12\.346/);
  i.setLang('en');
  assert.equal(i.lang, 'en');
  i.setLang('xx');
  assert.equal(i.lang, 'en');
});
```

**File:** `js/i18n/index.js`

```js
const LOCALES = { en: 'en-GB', mk: 'mk-MK' };

export function createI18n(dicts, lang = 'en') {
  let cur = dicts[lang] ? lang : 'en';
  const lookup = (l, key) => key.split('.').reduce((o, p) => (o == null ? undefined : o[p]), dicts[l]);
  const interp = (s, params) => s.replace(/\{(\w+)\}/g, (_, k) => (params && params[k] != null ? params[k] : `{${k}}`));
  const loc = () => LOCALES[cur] || 'en-GB';

  function t(key, params) {
    let v = lookup(cur, key);
    if (v == null) v = lookup('en', key);
    if (v == null) return key;
    if (typeof v === 'object') {
      const n = Number(params?.n ?? 0);
      v = v[new Intl.PluralRules(loc()).select(n)] ?? v.other;
    }
    return interp(String(v), params);
  }

  return {
    t,
    get lang() { return cur; },
    setLang(l) { if (dicts[l]) cur = l; },
    locale: loc,
    num: (n, opts) => new Intl.NumberFormat(loc(), opts).format(n ?? 0),
    date: (d, opts = { dateStyle: 'medium' }) => (d ? new Intl.DateTimeFormat(loc(), { timeZone: 'UTC', ...opts }).format(new Date(d)) : '—'),
    dateTime: (d) => (d ? new Intl.DateTimeFormat(loc(), { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Skopje' }).format(new Date(d)) : '—'),
    money: (amount, currency = 'MKD') => new Intl.NumberFormat(loc(), {
      style: 'currency', currency, maximumFractionDigits: currency === 'MKD' ? 0 : 2,
    }).format(amount ?? 0),
  };
}
```

The dictionaries `js/i18n/en.js` and `js/i18n/mk.js` are defined in Part 5, Task 17. To run this task's test, create both dictionaries first: the test imports them.

- [ ] Test (FAIL) → implement index.js plus the dictionaries from Task 17 → test (PASS).
- [ ] Commit: `feat(i18n): translator with mk plural rules and Intl formatting`.

### Task 5: Repository and IndexedDB adapter

**File:** `tests/domain/repo.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepo } from '../../js/store/repo.js';

test('put/get/all/where/count and version bumps', async () => {
  const r = createRepo();
  const v0 = r.version;
  r.put('users', { id: 'u1', name: 'A' });
  assert.equal(r.get('users', 'u1').name, 'A');
  assert.equal(r.get('users', 'nope'), null);
  assert.ok(r.version > v0);
  await r.bulkPut('users', [{ id: 'u2' }, { id: 'u3' }]);
  assert.equal(r.count('users'), 3);
  assert.equal(r.where('users', (u) => u.id !== 'u1').length, 2);
  await r.clear();
  assert.equal(r.count('users'), 0);
});

test('unknown collection throws', () => {
  const r = createRepo();
  assert.throws(() => r.put('nope', { id: 'x' }), /unknown collection/);
});

test('load reads from adapter and writes go through it', async () => {
  const calls = [];
  const adapter = {
    getAll: async (c) => (c === 'users' ? [{ id: 'p' }] : []),
    put: (c, x) => { calls.push(['put', c, x.id]); return Promise.resolve(); },
    bulkPut: async (c, xs) => { calls.push(['bulk', c, xs.length]); },
    clearAll: async () => { calls.push(['clear']); },
  };
  const r = createRepo(adapter);
  await r.load();
  assert.equal(r.get('users', 'p').id, 'p');
  r.put('users', { id: 'q' });
  await r.bulkPut('positions', [{ id: 'a' }]);
  await r.clear();
  assert.deepEqual(calls, [['put', 'users', 'q'], ['bulk', 'positions', 1], ['clear']]);
});
```

**File:** `js/store/collections.js`

```js
// All collections for V1, so the IndexedDB schema does not change between milestones.
export const COLLECTIONS = [
  'orgs', 'users', 'positions', 'models', 'equipment', 'installations',
  'workOrders', 'costLines', 'warrantyClaims', 'failureCodes', 'approvals',
  'pmTemplates', 'pmSchedules', 'pmOccurrences', 'inspectionTemplates', 'inspections',
  'parts', 'stockMovements', 'suppliers', 'purchaseOrders', 'documents',
  'audit', 'notifications', 'meta',
];
```

**File:** `js/store/repo.js`

```js
import { COLLECTIONS } from './collections.js';

// In-memory cache with optional write-through persistence adapter.
// Domain code depends only on this interface, so it can be swapped for an HTTP API later.
export function createRepo(adapter = null, { onError = (e) => console.error(e) } = {}) {
  const data = Object.fromEntries(COLLECTIONS.map((c) => [c, new Map()]));
  const col = (c) => {
    const m = data[c];
    if (!m) throw new Error(`unknown collection: ${c}`);
    return m;
  };
  const repo = {
    version: 0,
    async load() {
      if (!adapter) return;
      for (const c of COLLECTIONS) for (const rec of await adapter.getAll(c)) data[c].set(rec.id, rec);
      repo.version++;
    },
    get: (c, id) => col(c).get(id) ?? null,
    all: (c) => [...col(c).values()],
    where: (c, pred) => repo.all(c).filter(pred),
    count: (c) => col(c).size,
    put(c, rec) {
      col(c).set(rec.id, rec);
      repo.version++;
      if (adapter) Promise.resolve(adapter.put(c, rec)).catch(onError);
      return rec;
    },
    async bulkPut(c, recs) {
      const m = col(c);
      for (const r of recs) m.set(r.id, r);
      repo.version++;
      if (adapter) await adapter.bulkPut(c, recs);
    },
    async clear() {
      for (const c of COLLECTIONS) data[c].clear();
      repo.version++;
      if (adapter) await adapter.clearAll();
    },
  };
  return repo;
}
```

**File:** `js/store/db.js`

```js
// IndexedDB adapter (browser only). One object store per collection, keyPath 'id'.
export function openIdb(name, stores, version = 1) {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
    const req = indexedDB.open(name, version);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of stores) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(adapter(req.result, stores));
    req.onerror = () => reject(req.error);
  });
}

function adapter(db, stores) {
  const done = (tx) => new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });
  return {
    getAll(store) {
      return new Promise((res, rej) => {
        const r = db.transaction(store, 'readonly').objectStore(store).getAll();
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    },
    put(store, rec) {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(rec);
      return done(tx);
    },
    bulkPut(store, recs) {
      const tx = db.transaction(store, 'readwrite');
      const os = tx.objectStore(store);
      for (const r of recs) os.put(r);
      return done(tx);
    },
    clearAll() {
      const tx = db.transaction(stores, 'readwrite');
      for (const s of stores) tx.objectStore(s).clear();
      return done(tx);
    },
  };
}
```

- [ ] Test (FAIL) → implement → test (PASS). `db.js` is browser-only and is covered by the e2e tests.
- [ ] Commit: `feat(store): in-memory repo with IndexedDB adapter`.
