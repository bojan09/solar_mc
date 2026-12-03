# M1 Part 2 — Domain (Tasks 6–10)

### Task 6: Settings and the deterministic seed

**File:** `js/domain/settings.js`

```js
export const DEFAULT_STATUSES = [
  { id: 'operational', tone: 'ok' },
  { id: 'in_maintenance', tone: 'warn' },
  { id: 'not_working', tone: 'danger' },
  { id: 'out_of_service', tone: 'neutral' },
];

export const DEFAULT_SETTINGS = {
  employeeDirectEquipment: false,
  faultRule: 'ask', // 'auto' | 'ask' | 'none'
  failedInspectionRule: 'propose_wo',
  pmRule: 'create_wo',
  pmLeadDays: 7,
  requirePermit: true,
  priorityThresholds: { medium: 2000, high: 10000, critical: 40000 },
  tariff: 5500, // MKD per MWh
  fxEUR: 61.5,
  labourRate: 1200, // MKD per hour
  statuses: DEFAULT_STATUSES,
  employeePerms: {
    uploadPhotos: true,
    uploadDocs: false,
    uploadInspectionReports: true,
    replaceAttachments: false,
    woAttachments: true,
    manageInventory: false,
    managePOs: false,
    assignWO: false,
  },
  notificationRules: {},
};
```

**File:** `tests/domain/seed.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSeed, ORG_ID } from '../../js/seed/generate.js';
import { COLLECTIONS } from '../../js/store/collections.js';

const seed = generateSeed();
const C = seed.collections;

test('is deterministic for the same seed', () => {
  assert.equal(JSON.stringify(generateSeed()), JSON.stringify(seed));
  assert.notEqual(JSON.stringify(generateSeed({ seed: 7 })), JSON.stringify(seed));
});

test('only known collections', () => {
  for (const k of Object.keys(C)) assert.ok(COLLECTIONS.includes(k), k);
});

test('fleet shape: 5 sites, 21 blocks, 94 inverters, modules only at SK01', () => {
  const kinds = (k) => C.positions.filter((p) => p.kind === k);
  assert.equal(kinds('site').length, 5);
  assert.equal(kinds('block').length, 21);
  assert.equal(kinds('inverter').length, 94);
  assert.equal(kinds('module').length, 4400);
  assert.deepEqual([...new Set(kinds('module').map((p) => p.code.slice(0, 4)))], ['SK01']);
});

test('referential integrity and org scoping', () => {
  const pos = new Set(C.positions.map((p) => p.id));
  const eq = new Set(C.equipment.map((e) => e.id));
  const mdl = new Set(C.models.map((m) => m.id));
  for (const p of C.positions) if (p.parentId) assert.ok(pos.has(p.parentId), p.code);
  for (const e of C.equipment) assert.ok(mdl.has(e.modelId));
  for (const i of C.installations) { assert.ok(pos.has(i.positionId)); assert.ok(eq.has(i.equipmentId)); }
  for (const name of ['positions', 'equipment', 'installations', 'users', 'models']) {
    for (const r of C[name]) assert.equal(r.orgId, ORG_ID);
  }
});

test('one open installation per unit and per position; every inverter/module position filled', () => {
  const open = C.installations.filter((i) => !i.to);
  const byE = new Set(), byP = new Set();
  for (const i of open) {
    assert.ok(!byE.has(i.equipmentId)); assert.ok(!byP.has(i.positionId));
    byE.add(i.equipmentId); byP.add(i.positionId);
  }
  for (const p of C.positions) if (p.kind === 'inverter' || p.kind === 'module') assert.ok(byP.has(p.id), p.code);
});

test('unique codes and ids; several inverter statuses present', () => {
  assert.equal(new Set(C.positions.map((p) => p.code)).size, C.positions.length);
  assert.equal(new Set(C.positions.map((p) => p.id)).size, C.positions.length);
  const invIds = new Set(C.installations.filter((i) => C.positions.find((p) => p.id === i.positionId)?.kind === 'inverter').map((i) => i.equipmentId));
  const statuses = new Set(C.equipment.filter((e) => invIds.has(e.id)).map((e) => e.status));
  assert.ok(statuses.size >= 3, [...statuses].join());
});
```

**File:** `js/seed/generate.js`

```js
import { makeRng } from '../core/prng.js';
import { ulid } from '../core/ids.js';
import { DEFAULT_SETTINGS } from '../domain/settings.js';

// SYNTHETIC DEMO DATA. Parameters are realistic for North Macedonian C&I / small-utility PV,
// but no record represents a real asset. Replace with ingestion of real exports later (see docs/gaps.md).
export const SEED_VERSION = 1;
export const ORG_ID = 'org_sonce';
const ADMIN = 'usr_admin';
const STRING_LEN = 22;
const DC_AC_RATIO = 1.2;

const MODELS = [
  { key: 'hua100', type: 'inverter', manufacturer: 'Huawei', model: 'SUN2000-100KTL-M2', ratedKw: 100, mppts: 10, warrantyYears: 10, price: 330000, serialPrefix: 'HV21' },
  { key: 'sma110', type: 'inverter', manufacturer: 'SMA', model: 'Sunny Tripower CORE2 STP 110-60', ratedKw: 110, mppts: 12, warrantyYears: 5, price: 420000, serialPrefix: '3010' },
  { key: 'sun110', type: 'inverter', manufacturer: 'Sungrow', model: 'SG110CX', ratedKw: 110, mppts: 9, warrantyYears: 5, price: 300000, serialPrefix: 'A2290' },
  { key: 'ja550', type: 'module', manufacturer: 'JA Solar', model: 'JAM72S30-550/MR', wp: 550, warrantyYears: 12, price: 6800, serialPrefix: 'JA2105' },
];

const SITES = [
  { code: 'SK01', name: 'Skopje – Ilinden', city: 'Skopje', address: 'Industrial zone Ilinden bb, 1041 Ilinden', lat: 41.994, lng: 21.566, kwp: 2400, blocks: 4, models: ['hua100'], commissioned: '2021-06-15', detailed: true },
  { code: 'BT01', name: 'Bitola – Žabeni', city: 'Bitola', address: 'Žabeni bb, 7000 Bitola', lat: 41.064, lng: 21.39, kwp: 4800, blocks: 6, models: ['sma110', 'sun110'], commissioned: '2022-04-20' },
  { code: 'ST01', name: 'Štip – Novo Selo', city: 'Štip', address: 'Novo Selo bb, 2000 Štip', lat: 41.741, lng: 22.203, kwp: 1200, blocks: 3, models: ['hua100'], commissioned: '2020-09-01' },
  { code: 'KV01', name: 'Kavadarci – Vozarci', city: 'Kavadarci', address: 'Vozarci bb, 1430 Kavadarci', lat: 41.46, lng: 22.0, kwp: 600, blocks: 3, models: ['sun110'], commissioned: '2023-05-10' },
  { code: 'SR01', name: 'Strumica – Murtino', city: 'Strumica', address: 'Murtino bb, 2400 Strumica', lat: 41.42, lng: 22.69, kwp: 3000, blocks: 5, models: ['sma110'], commissioned: '2022-10-05' },
];

const USERS = [
  { key: 'admin', name: 'Aleksandar Petrovski', role: 'admin', email: 'a.petrovski@sonce.example', phone: '+389 70 100 200', active: true },
  { key: 'e1', name: 'Marija Trajkovska', role: 'employee', email: 'm.trajkovska@sonce.example', phone: '+389 70 100 201', active: true },
  { key: 'e2', name: 'Goran Nikolovski', role: 'employee', email: 'g.nikolovski@sonce.example', phone: '+389 70 100 202', active: true },
  { key: 'e3', name: 'Elena Dimitrova', role: 'employee', email: 'e.dimitrova@sonce.example', phone: '+389 70 100 203', active: true },
  { key: 'e4', name: 'Stefan Ilievski', role: 'employee', email: 's.ilievski@sonce.example', phone: '+389 70 100 204', active: false },
];

const pad = (n, w = 2) => String(n).padStart(w, '0');
function addYears(iso, n) {
  const d = new Date(iso);
  d.setUTCFullYear(d.getUTCFullYear() + n);
  return d.toISOString().slice(0, 10);
}

export function generateSeed({ seed = 20261203, today = '2026-12-03' } = {}) {
  const rng = makeRng(seed);
  const t0 = Date.parse('2020-01-01T00:00:00Z');
  let tick = 0;
  const newId = (prefix) => `${prefix}_${ulid(t0 + (tick++) * 1000, rng.next)}`;
  const stamp = (at) => ({ orgId: ORG_ID, createdAt: at, createdBy: ADMIN, updatedAt: at, updatedBy: ADMIN });
  const C = { orgs: [], users: [], models: [], positions: [], equipment: [], installations: [], audit: [], meta: [] };

  const T = '2020-01-01T08:00:00Z';
  C.orgs.push({ id: ORG_ID, name: 'Sonce Energija DOOEL', currency: 'MKD', secondaryCurrency: 'EUR', settings: structuredClone(DEFAULT_SETTINGS), ...stamp(T) });
  for (const u of USERS) {
    const { key, ...rest } = u;
    C.users.push({ id: `usr_${key}`, ...rest, permOverrides: {}, notificationPrefs: {}, ...stamp(T) });
  }
  const model = {};
  for (const m of MODELS) {
    const { key, ...rest } = m;
    model[key] = { id: `mdl_${key}`, ...rest, ...stamp(T) };
    C.models.push(model[key]);
  }

  const addPosition = (at, p) => {
    const rec = { id: newId('pos'), decommissioned: false, notes: '', ...p, ...stamp(at) };
    C.positions.push(rec);
    return rec;
  };
  const install = (m, pos, at, status, extra = {}) => {
    const eq = {
      id: newId('eq'), modelId: m.id, serial: `${m.serialPrefix}${rng.int(100000000, 999999999)}`,
      status, lifecycle: 'installed', purchaseDate: at.slice(0, 10), purchaseCost: m.price,
      warrantyEnd: addYears(at, m.warrantyYears), replacesId: null, replacedById: null, ...extra, ...stamp(at),
    };
    C.equipment.push(eq);
    C.installations.push({ id: newId('ins'), equipmentId: eq.id, positionId: pos.id, from: at, to: null, reason: 'initial', ...stamp(at) });
    return eq;
  };
  const inverterStatus = () => {
    const r = rng.next();
    if (r < 0.85) return 'operational';
    if (r < 0.92) return 'in_maintenance';
    if (r < 0.97) return 'not_working';
    return 'out_of_service';
  };

  function addStrings(inv, m, at) {
    const mod = model.ja550;
    const nStr = Math.round((inv.dcKWp * 1000) / mod.wp / STRING_LEN);
    const mppts = new Map();
    for (let k = 0; k < nStr; k++) {
      const mi = k % m.mppts;
      if (!mppts.has(mi)) mppts.set(mi, addPosition(at, { kind: 'mppt', parentId: inv.id, code: `${inv.code}-M${pad(mi + 1)}`, name: `MPPT ${mi + 1}` }));
      const str = addPosition(at, { kind: 'string', parentId: mppts.get(mi).id, code: `${inv.code}-S${pad(k + 1)}`, name: `String ${k + 1}`, moduleCount: STRING_LEN });
      for (let j = 0; j < STRING_LEN; j++) {
        const pos = addPosition(at, { kind: 'module', parentId: str.id, code: `${str.code}-${pad(j + 1)}`, name: `Module ${j + 1}` });
        install(mod, pos, at, rng.chance(0.004) ? 'not_working' : 'operational', { flashPmax: Math.round((mod.wp + rng.float(0, 5)) * 10) / 10 });
      }
    }
  }

  for (const s of SITES) {
    const at = `${s.commissioned}T09:00:00Z`;
    const site = addPosition(at, {
      kind: 'site', parentId: null, code: s.code, name: s.name, city: s.city, address: s.address,
      lat: s.lat, lng: s.lng, commissionedAt: s.commissioned,
      description: `${(s.kwp / 1000).toFixed(1)} MWp ground-mounted plant with string inverters.`,
    });
    const invModels = s.models.map((k) => model[k]);
    const avgKw = invModels.reduce((a, m) => a + m.ratedKw, 0) / invModels.length;
    const nInv = Math.round(s.kwp / DC_AC_RATIO / avgKw);
    const cols = Math.ceil(Math.sqrt(s.blocks));
    const rows = Math.ceil(s.blocks / cols);
    const W = 1000, H = 640, gap = 24;
    const bw = (W - gap * (cols + 1)) / cols, bh = (H - gap * (rows + 1)) / rows;
    const blocks = [];
    for (let b = 0; b < s.blocks; b++) {
      const letter = String.fromCharCode(65 + b);
      const col = b % cols, row = Math.floor(b / cols);
      blocks.push(addPosition(at, {
        kind: 'block', parentId: site.id, code: `${s.code}-${letter}`, name: `Block ${letter}`,
        layout: { x: Math.round(gap + col * (bw + gap)), y: Math.round(gap + row * (bh + gap)), w: Math.round(bw), h: Math.round(bh) },
      }));
    }
    const perBlock = Math.ceil(nInv / blocks.length);
    for (let i = 0; i < nInv; i++) {
      const blk = blocks[i % blocks.length];
      const slot = Math.floor(i / blocks.length);
      const m = invModels[i % invModels.length];
      const L = blk.layout;
      const n = pad(i + 1);
      const inv = addPosition(at, {
        kind: 'inverter', parentId: blk.id, code: `${blk.code}-INV${n}`, name: `Inverter ${n}`,
        ratedKw: m.ratedKw, dcKWp: Math.round(m.ratedKw * DC_AC_RATIO * 10) / 10,
        layout: { x: Math.round(L.x + (slot + 0.5) * (L.w / perBlock)), y: Math.round(L.y + L.h - 20) },
      });
      install(m, inv, at, inverterStatus());
      if (s.detailed) addStrings(inv, m, at);
    }
  }

  C.audit.push({
    id: 'aud_seed', orgId: ORG_ID, at: `${today}T07:00:00Z`, actorId: 'system', action: 'seed.import',
    entityType: 'org', entityId: ORG_ID, siteId: null, positionId: null, before: null, after: null, reason: null,
    summary: { key: 'audit.seed.import', params: {} },
  });
  C.meta.push({ id: 'seedVersion', value: SEED_VERSION }, { id: 'simToday', value: null });
  return { version: SEED_VERSION, collections: C };
}
```

**File:** `tools/seed.mjs`

```js
import { writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { generateSeed } from '../js/seed/generate.js';

const out = generateSeed();
const json = JSON.stringify(out);
mkdirSync('data', { recursive: true });
writeFileSync('data/seed.json', json);
const counts = Object.fromEntries(Object.entries(out.collections).map(([k, v]) => [k, v.length]));
console.log(counts);
console.log('sha256:', createHash('sha256').update(json).digest('hex').slice(0, 16));
```

Expected inverter counts: SK01 20, BT01 36, ST01 10, KV01 5, SR01 23, for 94 in total. Blocks: 4+6+3+3+5 = 21. Modules: 20 inverters × 10 strings × 22 modules = 4,400.

- [ ] Test (FAIL) → implement → test (PASS). Run `npm run seed` and record the counts.
- [ ] Commit: `feat(seed): deterministic synthetic fleet generator`.

### Task 7: Hierarchy queries

**File:** `tests/domain/hierarchy.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepo } from '../../js/store/repo.js';
import { generateSeed } from '../../js/seed/generate.js';
import * as H from '../../js/domain/hierarchy.js';

const { collections } = generateSeed();
const repo = createRepo();
for (const [c, rows] of Object.entries(collections)) await repo.bulkPut(c, rows);
const byKind = (k) => collections.positions.filter((p) => p.kind === k);

test('counts derive from records', () => {
  const c = H.countByKind(repo);
  assert.equal(c.site, 5);
  assert.equal(c.block, byKind('block').length);
  assert.equal(c.inverter, byKind('inverter').length);
  assert.equal(c.module, byKind('module').length);
});

test('status counts sum to inverter count', () => {
  const s = H.statusCounts(repo, null, 'inverter');
  assert.equal(Object.values(s).reduce((a, b) => a + b, 0), byKind('inverter').length);
});

test('ancestors, siteOf, positionPath', () => {
  const mod = byKind('module')[0];
  assert.deepEqual(H.ancestors(repo, mod.id).map((a) => a.kind), ['site', 'block', 'inverter', 'mppt', 'string']);
  assert.equal(H.siteOf(repo, mod.id).code, 'SK01');
  assert.equal(H.positionPath(repo, mod.id).at(-1).id, mod.id);
  const site = byKind('site')[0];
  assert.equal(H.siteOf(repo, site.id).id, site.id);
});

test('subtree of a site contains only its positions', () => {
  const st = byKind('site').find((s) => s.code === 'ST01');
  const sub = H.subtree(repo, st.id);
  assert.ok(sub.every((p) => p.code.startsWith('ST01')));
  assert.equal(sub.filter((p) => p.kind === 'inverter').length, 10);
});

test('kWp of detailed site derives from modules and is near design', () => {
  const sk = byKind('site').find((s) => s.code === 'SK01');
  const k = H.kwp(repo, sk.id);
  assert.ok(Math.abs(k - 2400) / 2400 < 0.05, String(k));
  const st = byKind('site').find((s) => s.code === 'ST01');
  assert.equal(H.kwp(repo, st.id), 1200);
});

test('current equipment follows installations and index invalidates on write', () => {
  const inv = byKind('inverter')[0];
  const eq = H.currentEquipment(repo, inv.id);
  assert.ok(eq);
  assert.equal(H.currentPosition(repo, eq.id).id, inv.id);
  const ins = H.currentInstallation(repo, inv.id);
  repo.put('installations', { ...ins, to: '2026-12-01T00:00:00Z' });
  assert.equal(H.currentEquipment(repo, inv.id), null);
  assert.equal(H.currentPosition(repo, eq.id), null);
  assert.equal(H.statusCounts(repo, inv.parentId, 'inverter').empty, 1);
  repo.put('installations', ins);
  assert.equal(H.currentEquipment(repo, inv.id).id, eq.id);
});
```

**File:** `js/domain/hierarchy.js`

```js
// Functional-location tree queries. All counts are derived here; nothing is stored as a total.
const cache = new WeakMap();
const ROOT = '__root';

export function index(repo) {
  const hit = cache.get(repo);
  if (hit && hit.version === repo.version) return hit;
  const children = new Map();
  for (const p of repo.all('positions')) {
    if (p.decommissioned) continue;
    const k = p.parentId ?? ROOT;
    if (!children.has(k)) children.set(k, []);
    children.get(k).push(p);
  }
  for (const arr of children.values()) arr.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const byPos = new Map(), byEq = new Map();
  for (const i of repo.all('installations')) {
    if (i.to) continue;
    byPos.set(i.positionId, i);
    byEq.set(i.equipmentId, i);
  }
  const idx = { version: repo.version, children, byPos, byEq };
  cache.set(repo, idx);
  return idx;
}

export const childrenOf = (repo, id) => index(repo).children.get(id ?? ROOT) || [];

export function subtree(repo, id = null) {
  const out = [];
  const stack = id ? [repo.get('positions', id)] : [...childrenOf(repo, null)];
  while (stack.length) {
    const p = stack.pop();
    if (!p) continue;
    out.push(p);
    stack.push(...childrenOf(repo, p.id));
  }
  return out;
}

export function ancestors(repo, id) {
  const out = [];
  let p = repo.get('positions', id);
  while (p && p.parentId) {
    p = repo.get('positions', p.parentId);
    if (p) out.unshift(p);
  }
  return out;
}

export const positionPath = (repo, id) => [...ancestors(repo, id), repo.get('positions', id)].filter(Boolean);

export function siteOf(repo, id) {
  const p = repo.get('positions', id);
  if (!p) return null;
  return p.kind === 'site' ? p : ancestors(repo, id)[0] || null;
}

export const currentInstallation = (repo, positionId) => index(repo).byPos.get(positionId) || null;

export function currentEquipment(repo, positionId) {
  const i = currentInstallation(repo, positionId);
  return i ? repo.get('equipment', i.equipmentId) : null;
}

export function currentPosition(repo, equipmentId) {
  const i = index(repo).byEq.get(equipmentId);
  return i ? repo.get('positions', i.positionId) : null;
}

export function countByKind(repo, rootId = null) {
  const r = { site: 0, block: 0, inverter: 0, mppt: 0, string: 0, module: 0 };
  for (const p of subtree(repo, rootId)) r[p.kind]++;
  return r;
}

export function statusCounts(repo, rootId = null, kind = 'inverter') {
  const r = {};
  for (const p of subtree(repo, rootId)) {
    if (p.kind !== kind) continue;
    const e = currentEquipment(repo, p.id);
    const s = e ? e.status : 'empty';
    r[s] = (r[s] || 0) + 1;
  }
  return r;
}

// kWp: modules where tracked; otherwise the inverter's design DC capacity.
export function kwp(repo, positionId) {
  const p = repo.get('positions', positionId);
  if (!p) return 0;
  if (p.kind === 'module') {
    const e = currentEquipment(repo, p.id);
    const m = e && repo.get('models', e.modelId);
    return (m?.wp || 0) / 1000;
  }
  const kids = childrenOf(repo, p.id);
  if (p.kind === 'inverter' && !kids.length) return p.dcKWp || 0;
  return kids.reduce((s, c) => s + kwp(repo, c.id), 0);
}
```

- [ ] Test (FAIL) → implement → test (PASS).
- [ ] Commit: `feat(domain): hierarchy index and derived counts`.

### Task 8: Permissions

**File:** `tests/domain/permissions.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { can } from '../../js/domain/permissions.js';
import { DEFAULT_SETTINGS as S } from '../../js/domain/settings.js';

const admin = { id: 'a', role: 'admin', active: true, permOverrides: {} };
const emp = { id: 'e', role: 'employee', active: true, permOverrides: {} };

test('admin can do everything', () => {
  for (const c of ['delete', 'configure', 'manageEmployees', 'uploadDocs', 'editRecords', 'directEquipment']) assert.ok(can(admin, c, S), c);
});

test('employee base capabilities yes; admin-only no, even with override', () => {
  for (const c of ['view', 'editRecords', 'createWO', 'updateWO', 'completeWO']) assert.ok(can(emp, c, S), c);
  for (const c of ['delete', 'configure', 'manageEmployees']) {
    assert.equal(can(emp, c, S), false, c);
    assert.equal(can({ ...emp, permOverrides: { [c]: true } }, c, S), false, c);
  }
});

test('org defaults and per-user overrides', () => {
  assert.equal(can(emp, 'uploadDocs', S), false);
  assert.equal(can(emp, 'uploadPhotos', S), true);
  assert.equal(can({ ...emp, permOverrides: { uploadDocs: true } }, 'uploadDocs', S), true);
  assert.equal(can({ ...emp, permOverrides: { uploadPhotos: false } }, 'uploadPhotos', S), false);
  assert.equal(can(emp, 'uploadDocs', { ...S, employeePerms: { ...S.employeePerms, uploadDocs: true } }), true);
});

test('direct equipment creation follows setting', () => {
  assert.equal(can(emp, 'directEquipment', S), false);
  assert.equal(can(emp, 'directEquipment', { ...S, employeeDirectEquipment: true }), true);
});

test('inactive or missing users can do nothing; unknown caps denied', () => {
  assert.equal(can({ ...admin, active: false }, 'view', S), false);
  assert.equal(can(null, 'view', S), false);
  assert.equal(can(emp, 'launchRockets', S), false);
});
```

**File:** `js/domain/permissions.js`

```js
export const ADMIN_ONLY = ['delete', 'manageEmployees', 'configure'];
export const EMPLOYEE_BASE = ['view', 'editRecords', 'createWO', 'updateWO', 'completeWO'];

// Resolution order for employees: admin-only → base → setting-driven → user override → org default.
export function can(user, cap, settings) {
  if (!user || !user.active) return false;
  if (user.role === 'admin') return true;
  if (ADMIN_ONLY.includes(cap)) return false;
  if (EMPLOYEE_BASE.includes(cap)) return true;
  if (cap === 'directEquipment') return !!settings?.employeeDirectEquipment;
  const override = user.permOverrides?.[cap];
  if (override !== undefined) return !!override;
  return !!settings?.employeePerms?.[cap];
}
```

- [ ] Test (FAIL) → implement → test (PASS).
- [ ] Commit: `feat(domain): permission resolution`.

### Task 9: Dispatcher and M1 actions

**File:** `tests/domain/dispatch.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepo } from '../../js/store/repo.js';
import { generateSeed } from '../../js/seed/generate.js';
import { createDispatcher } from '../../js/domain/dispatch.js';
import { registerCoreActions } from '../../js/domain/actions/index.js';
import { createClock } from '../../js/core/dates.js';
import { createBus } from '../../js/core/events.js';
import * as H from '../../js/domain/hierarchy.js';

async function setup() {
  const repo = createRepo();
  const { collections } = generateSeed();
  for (const [c, rows] of Object.entries(collections)) await repo.bulkPut(c, rows);
  const bus = createBus();
  let n = 0;
  const d = createDispatcher({ repo, clock: createClock(() => '2026-12-03'), newId: (p) => `${p}_${++n}`, bus });
  registerCoreActions(d);
  const inv = collections.positions.find((p) => p.kind === 'inverter');
  return { repo, d, bus, inv, eq: H.currentEquipment(repo, inv.id), admin: repo.get('users', 'usr_admin') };
}

test('setStatus updates equipment and writes a complete audit entry', async () => {
  const { repo, d, inv, eq, admin } = await setup();
  const target = eq.status === 'not_working' ? 'operational' : 'not_working';
  const r = d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: target, reason: 'Fan noise' }, admin);
  assert.equal(r.ok, true);
  assert.equal(repo.get('equipment', eq.id).status, target);
  assert.equal(repo.get('equipment', eq.id).updatedBy, 'usr_admin');
  const a = repo.all('audit').find((x) => x.action === 'equipment.setStatus');
  assert.equal(a.actorId, 'usr_admin');
  assert.equal(a.entityId, eq.id);
  assert.equal(a.positionId, inv.id);
  assert.equal(a.siteId, H.siteOf(repo, inv.id).id);
  assert.deepEqual(a.before, { status: eq.status });
  assert.deepEqual(a.after, { status: target });
  assert.equal(a.reason, 'Fan noise');
  assert.ok(a.at.startsWith('2026-12-03T'));
});

test('marking not_working returns the configured fault rule', async () => {
  const { repo, d, eq, admin } = await setup();
  if (eq.status === 'not_working') d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'operational', reason: 'x' }, admin);
  const r = d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'not_working', reason: 'Offline' }, admin);
  assert.equal(r.result.followUp, repo.all('orgs')[0].settings.faultRule);
});

test('validation errors leave data untouched and write no audit', async () => {
  const { repo, d, eq, admin } = await setup();
  const before = repo.count('audit');
  const run = (p) => d.dispatch('equipment.setStatus', p, admin).error;
  assert.equal(run({ equipmentId: 'nope', status: 'operational', reason: 'x' }), 'not_found');
  assert.equal(run({ equipmentId: eq.id, status: 'bogus', reason: 'x' }), 'invalid_status');
  assert.equal(run({ equipmentId: eq.id, status: eq.status, reason: 'x' }), 'same_status');
  const other = eq.status === 'operational' ? 'in_maintenance' : 'operational';
  assert.equal(run({ equipmentId: eq.id, status: other, reason: '  ' }), 'reason_required');
  assert.equal(repo.count('audit'), before);
});

test('inactive user is forbidden; unknown action rejected', async () => {
  const { repo, d, eq } = await setup();
  const inactive = repo.get('users', 'usr_e4');
  assert.equal(d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'out_of_service', reason: 'x' }, inactive).error, 'forbidden');
  assert.equal(d.dispatch('nope', {}, repo.get('users', 'usr_admin')).error, 'unknown_action');
});

test('position.update allows whitelisted fields only; no-op writes no audit', async () => {
  const { repo, d, inv } = await setup();
  const emp = repo.get('users', 'usr_e1');
  assert.equal(d.dispatch('position.update', { positionId: inv.id, changes: { code: 'X' } }, emp).error, 'invalid_field');
  assert.equal(d.dispatch('position.update', { positionId: inv.id, changes: { name: ' ' } }, emp).error, 'name_required');
  const r = d.dispatch('position.update', { positionId: inv.id, changes: { notes: 'Fan replaced 2025' } }, emp);
  assert.equal(r.ok, true);
  assert.equal(repo.get('positions', inv.id).notes, 'Fan replaced 2025');
  const count = repo.count('audit');
  const noop = d.dispatch('position.update', { positionId: inv.id, changes: { notes: 'Fan replaced 2025' } }, emp);
  assert.equal(noop.ok, true);
  assert.equal(repo.count('audit'), count);
});

test('emits change on success', async () => {
  const { d, bus, eq, admin } = await setup();
  let fired = 0;
  bus.on('change', () => fired++);
  const other = eq.status === 'operational' ? 'in_maintenance' : 'operational';
  d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: other, reason: 'x' }, admin);
  assert.equal(fired, 1);
});
```

**File:** `js/domain/dispatch.js`

```js
import { can } from './permissions.js';

// Single write path. Handler shape:
// { cap, validate(ctx, payload) -> errorCode|null, apply(ctx, payload) -> {
//     writes: [{collection, record}], entityType, entityId, siteId, positionId,
//     before, after, reason, summary: {key, params}, result, noop } }
export function createDispatcher({ repo, clock, newId, bus }) {
  const handlers = new Map();
  return {
    register(name, handler) { handlers.set(name, handler); },
    has: (name) => handlers.has(name),
    dispatch(name, payload, actor) {
      const h = handlers.get(name);
      if (!h) return { ok: false, error: 'unknown_action' };
      const org = repo.get('orgs', actor?.orgId) || repo.all('orgs')[0];
      const settings = org?.settings || {};
      if (h.cap && !can(actor, h.cap, settings)) return { ok: false, error: 'forbidden' };
      const ctx = { repo, actor, settings, org, now: clock.nowIso(), clock, newId };
      const err = h.validate ? h.validate(ctx, payload) : null;
      if (err) return { ok: false, error: err };
      const out = h.apply(ctx, payload);
      if (out.noop) return { ok: true, result: out.result, noop: true };
      for (const w of out.writes) repo.put(w.collection, w.record);
      const audit = {
        id: newId('aud'), orgId: actor.orgId, at: ctx.now, actorId: actor.id, action: name,
        entityType: out.entityType, entityId: out.entityId, siteId: out.siteId ?? null,
        positionId: out.positionId ?? null, before: out.before ?? null, after: out.after ?? null,
        reason: out.reason ?? null, summary: out.summary,
      };
      repo.put('audit', audit);
      bus?.emit('change', { action: name, audit });
      return { ok: true, result: out.result, audit };
    },
  };
}
```

**File:** `js/domain/actions/equipment.js`

```js
import { currentPosition, siteOf } from '../hierarchy.js';

export const setStatus = {
  cap: 'editRecords',
  validate(ctx, { equipmentId, status, reason }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    if (!eq) return 'not_found';
    if (!ctx.settings.statuses?.some((s) => s.id === status)) return 'invalid_status';
    if (eq.status === status) return 'same_status';
    if (!reason || !String(reason).trim()) return 'reason_required';
    return null;
  },
  apply(ctx, { equipmentId, status, reason }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    const pos = currentPosition(ctx.repo, eq.id);
    const site = pos ? siteOf(ctx.repo, pos.id) : null;
    return {
      writes: [{ collection: 'equipment', record: { ...eq, status, updatedAt: ctx.now, updatedBy: ctx.actor.id } }],
      entityType: 'equipment', entityId: eq.id, siteId: site?.id ?? null, positionId: pos?.id ?? null,
      before: { status: eq.status }, after: { status }, reason: String(reason).trim(),
      summary: { key: 'audit.equipment.setStatus', params: { code: pos?.code ?? eq.serial, from: { t: `status.${eq.status}` }, to: { t: `status.${status}` } } },
      // M2 consumes followUp to run the configured fault rule (auto / ask / none).
      result: { followUp: status === 'not_working' ? ctx.settings.faultRule : null },
    };
  },
};
```

**File:** `js/domain/actions/position.js`

```js
import { siteOf } from '../hierarchy.js';

export const EDITABLE = {
  site: ['name', 'city', 'address', 'description'],
  block: ['name', 'notes'],
  inverter: ['name', 'notes'],
  mppt: ['name', 'notes'],
  string: ['name', 'notes'],
  module: ['notes'],
};

export const update = {
  cap: 'editRecords',
  validate(ctx, { positionId, changes }) {
    const p = ctx.repo.get('positions', positionId);
    if (!p) return 'not_found';
    const allowed = EDITABLE[p.kind] || [];
    for (const k of Object.keys(changes || {})) if (!allowed.includes(k)) return 'invalid_field';
    if ('name' in changes && !String(changes.name).trim()) return 'name_required';
    return null;
  },
  apply(ctx, { positionId, changes }) {
    const p = ctx.repo.get('positions', positionId);
    const before = {}, after = {};
    for (const [k, v] of Object.entries(changes)) {
      const val = typeof v === 'string' ? v.trim() : v;
      if ((p[k] ?? '') !== val) { before[k] = p[k] ?? ''; after[k] = val; }
    }
    const fields = Object.keys(after);
    return {
      noop: fields.length === 0,
      writes: [{ collection: 'positions', record: { ...p, ...after, updatedAt: ctx.now, updatedBy: ctx.actor.id } }],
      entityType: 'position', entityId: p.id, siteId: siteOf(ctx.repo, p.id)?.id ?? null, positionId: p.id,
      before, after,
      summary: { key: 'audit.position.update', params: { code: p.code, fields: fields.join(', ') } },
    };
  },
};
```

**File:** `js/domain/actions/index.js`

```js
import * as equipment from './equipment.js';
import * as position from './position.js';

export function registerCoreActions(dispatcher) {
  dispatcher.register('equipment.setStatus', equipment.setStatus);
  dispatcher.register('position.update', position.update);
}
```

- [ ] Test (FAIL) → implement → test (PASS).
- [ ] Commit: `feat(domain): dispatcher with audit, status and position actions`.

### Task 10: Table state and router (pure)

**File:** `tests/domain/ui-pure.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyTableState } from '../../js/ui/components/tableState.js';
import { compile, matchRoute } from '../../js/ui/router.js';

const cols = [{ key: 'code' }, { key: 'n' }, { key: 'label', text: (r) => `L${r.code}` }];
const rows = [{ code: 'B2', n: 10 }, { code: 'A10', n: 2 }, { code: 'A9', n: 30 }];

test('search across columns incl. text functions', () => {
  assert.equal(applyTableState(rows, cols, { q: 'la10' }).total, 1);
  assert.equal(applyTableState(rows, cols, { q: '  ' }).total, 3);
});

test('numeric-aware sort, desc', () => {
  assert.deepEqual(applyTableState(rows, cols, { sort: 'code' }).rows.map((r) => r.code), ['A9', 'A10', 'B2']);
  assert.deepEqual(applyTableState(rows, cols, { sort: 'n', dir: 'desc' }).rows.map((r) => r.n), [30, 10, 2]);
});

test('paginates and clamps page; empty result', () => {
  const many = Array.from({ length: 60 }, (_, i) => ({ code: `C${i}`, n: i }));
  const r = applyTableState(many, cols, { page: 9, pageSize: 25 });
  assert.deepEqual([r.page, r.pages, r.rows.length, r.from, r.to], [3, 3, 10, 51, 60]);
  const e = applyTableState([], cols, {});
  assert.deepEqual([e.page, e.pages, e.from, e.to, e.total], [1, 1, 0, 0, 0]);
});

test('router matches root, params, query, fallback; decodes', () => {
  const R = compile([{ path: '/' }, { path: '/sites/:id' }, { path: '*' }]);
  assert.equal(matchRoute(R, '').route.path, '/');
  assert.equal(matchRoute(R, '#/').route.path, '/');
  const m = matchRoute(R, '#/sites/pos_1?tab=blocks');
  assert.equal(m.route.path, '/sites/:id');
  assert.deepEqual(m.params, { id: 'pos_1' });
  assert.deepEqual(m.query, { tab: 'blocks' });
  assert.equal(matchRoute(R, '#/nope').route.path, '*');
  assert.equal(matchRoute(R, '#/sites/a%20b').params.id, 'a b');
});
```

**File:** `js/ui/components/tableState.js`

```js
// Pure search → sort → paginate. Columns: {key, text?(row), sortValue?(row), searchable?}.
export function applyTableState(rows, columns, { q = '', sort = null, dir = 'asc', page = 1, pageSize = 25 } = {}) {
  const valueOf = (c, r) => (c.text ? c.text(r) : r[c.key]);
  let out = rows;
  const needle = String(q).trim().toLowerCase();
  if (needle) {
    const searchCols = columns.filter((c) => c.searchable !== false);
    out = out.filter((r) => searchCols.map((c) => valueOf(c, r) ?? '').join(' ').toLowerCase().includes(needle));
  }
  if (sort) {
    const col = columns.find((c) => c.key === sort);
    if (col) {
      const val = col.sortValue || ((r) => valueOf(col, r));
      out = [...out].sort((a, b) => {
        const x = val(a), y = val(b);
        const cmp = typeof x === 'number' && typeof y === 'number'
          ? x - y
          : String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true });
        return dir === 'desc' ? -cmp : cmp;
      });
    }
  }
  const total = out.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const p = Math.min(Math.max(1, Number(page) || 1), pages);
  return {
    rows: out.slice((p - 1) * pageSize, p * pageSize),
    total, page: p, pages,
    from: total ? (p - 1) * pageSize + 1 : 0,
    to: Math.min(p * pageSize, total),
  };
}
```

**File:** `js/ui/router.js`

```js
export function compile(routes) {
  return routes.map((r) => ({
    ...r,
    re: r.path === '*' ? /^.*$/ : new RegExp(`^${r.path.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`),
  }));
}

export function matchRoute(compiled, hash) {
  const rawHash = String(hash || '').replace(/^#/, '') || '/';
  const [path, qs = ''] = rawHash.split('?');
  for (const r of compiled) {
    const m = path.match(r.re);
    if (m) {
      const params = Object.fromEntries(Object.entries(m.groups || {}).map(([k, v]) => [k, decodeURIComponent(v)]));
      return { route: r, params, query: Object.fromEntries(new URLSearchParams(qs)) };
    }
  }
  return null;
}
```

- [ ] Test (FAIL) → implement → test (PASS).
- [ ] Commit: `feat(ui): pure table state and hash router`.
